const crypto = require('crypto')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const path = require('path')
const { sign, TOKEN_EXP_SECONDS } = require('../../helpers/jwt')
const { rateLimitByIp } = require('../../helpers/rateLimit')
const User = require('../../models/user')
const Restaurant = require('../../models/restaurant')
const Owner = require('../../models/owner')
const Otp = require('../../models/otp')
const Reset = require('../../models/reset')

const hashOtp = otp => crypto.createHash('sha256').update(String(otp)).digest('hex')

const safeHexEqual = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'))
}
const { sendEmail, sendTextEmail } = require('../../helpers/email')
const {
  signupTemplate,
  signupText,
  resetPasswordTemplate
} = require('../../helpers/templates')
const { requireAuth, requireRole, ADMIN_ROLES } = require('../../helpers/guards');
const { recordAuditLog } = require('../../helpers/auditLog');

const redactUser = doc => {
  const { password, ...rest } = doc
  return rest
}
const { checkPhoneAlreadyUsed } = require('../../helpers/utilities')
const { transformUser, transformRestaurants, transformOwner } = require('./merge')
const { sendOtpToPhone } = require('../../helpers/sms')
const { sendUserInfoToZapier } = require('../../helpers/api')
const Configuration = require('../../models/configuration')

module.exports = {
  Query: {
  profile: async (_,_args, { req }) => {
  if (!req || !req.isAuth) {
    throw new Error('Unauthenticated');
  }
  try {
    const { userId, userType } = req;

    if (userType === 'USER') {
      const user = await User.findById(userId);
      if (!user) throw new Error('User does not exist');
      return transformUser(user);
    }

    // For ADMIN / VENDOR tokens (stored in owners collection)
    const owner = await Owner.findById(userId);
    if (!owner) throw new Error('User does not exist');
    return transformOwner(owner);
  } catch (err) {
    console.log(err);
    throw err;
  }
},
    users: async(_, args, { req }) => {
      console.log('users')
      try {
        requireRole(req, ADMIN_ROLES)
        // TODO: need pagination here
        const users = await User.find()
        return users.map(user => {
          return transformUser(user)
        })
      } catch (err) {
        console.log(err)
        throw err
      }
    },
    user: async(_, { id }, { req }) => {
      try {
        requireRole(req, ADMIN_ROLES)
        const user = await User.findById(id)
        if (!user) throw new Error('User does not exist')
        return transformUser(user)
      } catch (err) {
        console.log(err)
        throw err
      }
    },
    userFavourite: async(_, args, { res, req }) => {
      if (!req.isAuth) {
        throw new Error('Unauthenticated')
      }
      try {
        // Fixing zones issues
        // if (!zones.length) return { restaurants: [] }
        // console.log(restaurants)
        const user = await User.findById(req.userId)
        if (!user) throw new Error('Unauthenticated')
        console.log(user)
        const configuration = await Configuration.findOne()
        const restaurants = await Restaurant.find({
          _id: { $in: user.favourite },
          ...(configuration?.singleVendorId ? { owner: configuration.singleVendorId } : {})
          // zone: { $in: zones.map(z => z.id) },
          // isAvailable: true,
          // isActive: true
        })
        console.log(restaurants)
        return transformRestaurants(restaurants)
      } catch (err) {
        console.log(err)
        throw err
      }
    }
  },
  Mutation: {
    sendFormSubmission: async(_, args) => {
      console.log('sendFormSubmission', args)
      try {
        const { name, email, message } = args.formSubmissionInput
        if (!name || !email || !message) {
          throw new Error('Invalid input')
        }
        const htmlTemplate = `
          <h3>Form Submission</h3>
          <p>Name: ${name}</p>
          <p>Email: ${email}</p>
          <p>Message: ${message}</p>
        `
        const emailResult = await sendTextEmail(
          process.env.FORM_SUBMISSION_EMAIL,
          'Form Submission',
          htmlTemplate
        )
        if (emailResult) {
          return {
            message: 'Form submission was successful',
            status: 'Success'
          }
        } else {
          return {
            message: 'Form submission was not successful',
            status: 'Failed'
          }
        }
      } catch (err) {
        console.log('Error when sending Email', err)
        throw new Error(`Error when sending Email ${err}`)
      }
    },
    emailExist: async(_, args, { res, req }) => {
      console.log('CheckingEmail')
      console.log(args)
      try {
        const emailExist = await User.findOne({ email: args.email })
        if (emailExist) {
          return emailExist
        } else {
          return 'null'
        }
      } catch (err) {
        console.log(err)
        throw err
      }
    },
    phoneExist: async(_, args, { res, req }) => {
      console.log('CheckingPhone')
      try {
        const phoneExist = await User.findOne({ phone: args.phone })
        if (phoneExist) {
          return phoneExist
        } else {
          return 'null'
        }
      } catch (err) {
        console.log(err)
        throw err
      }
    },
    createUser: async(_, args, context) => {
      console.log('createUser', args.userInput)
      try {
        if (args.userInput.appleId) {
          const existingAppleId = await User.findOne({
            appleId: args.userInput.appleId
          })
          if (existingAppleId) {
            throw new Error('Apple account is already registered. Please Login')
          }
        }
        if (args.userInput.email) {
          const existingEmail = await User.findOne({
            email: args.userInput.email
          })
          if (existingEmail) {
            throw new Error('Email is already associated with another account.')
          }
        }
        if (args.userInput.phone) {
          const existingPhone = await User.findOne({
            phone: args.userInput.phone
          })
          if (existingPhone) {
            throw new Error('Phone is already associated with another account.')
          }
        }
        const hashedPassword = await bcrypt.hash(args.userInput.password, 12)
        const userDetails = {
          appleId: args.userInput.appleId,
          email: args.userInput.email,
          password: hashedPassword,
          phone: args.userInput.phone,
          name: args.userInput.name,
          notificationToken: args.userInput.notificationToken,
          isOrderNotification: !!args.userInput.notificationToken,
          isOfferNotification: !!args.userInput.notificationToken,
          userType: 'default',
          emailIsVerified: true
        }
        const user = new User(userDetails)

        sendUserInfoToZapier({
          email: args.userInput.email,
          phone: args.userInput.phone,
          name: args.userInput.name
        })

        const result = await user.save()
        const attachment = path.join(
          __dirname,
          '../../public/assets/tempImages/btb.png'
        )
        const signupTemp = await signupTemplate(args.userInput)
        sendEmail(
          result.email,
          'Account Creation',
          signupText,
          signupTemp,
          attachment
        )
        const token = sign(
          {
            userId: result.id,
            email: result.email || result.appleId,
            userType: 'USER',
          }
        )
        console.log({
          ...result._doc,
          userId: result.id,
          token: token,
          tokenExpiration: TOKEN_EXP_SECONDS
        })
        return {
          ...result._doc,
          userId: result.id,
          token: token,
          tokenExpiration: TOKEN_EXP_SECONDS
        }
      } catch (err) {
        throw err
      }
    },
    Deactivate: async(_, args, { req, res }) => {
      // Self-service only (customer/web "deactivate my account") — always acts
      // on the caller's own session, never on the `email` argument, to avoid
      // one user being able to deactivate another by guessing their email.
      requireAuth(req)
      const user = await User.findById(req.userId)
      if (!user) throw new Error('User does not exist')
      user.isActive = args.isActive
      user.status = args.isActive ? 'active' : 'deactivate'
      await user.save()
      return transformUser(user)
    },
    updateUserStatus: async(_, args, { req }) => {
      try {
        requireRole(req, ADMIN_ROLES)
        const user = await User.findById(args.id)
        if (!user) throw new Error('User does not exist')
        const oldData = redactUser(user._doc)
        user.status = args.status
        user.isActive = args.status === 'active'
        const result = await user.save()
        await recordAuditLog({
          req,
          action: 'UPDATE_USER_STATUS',
          targetType: 'User',
          targetId: result.id,
          changes: { oldData, newData: redactUser(result._doc) }
        })
        return transformUser(result)
      } catch (err) {
        console.log(err)
        throw err
      }
    },
    updateUserNotes: async(_, args, { req }) => {
      try {
        requireRole(req, ADMIN_ROLES)
        const user = await User.findById(args.id)
        if (!user) throw new Error('User does not exist')
        const oldData = redactUser(user._doc)
        user.notes = args.notes
        const result = await user.save()
        await recordAuditLog({
          req,
          action: 'UPDATE_USER_NOTES',
          targetType: 'User',
          targetId: result.id,
          changes: { oldData, newData: redactUser(result._doc) }
        })
        return transformUser(result)
      } catch (err) {
        console.log(err)
        throw err
      }
    },
    deleteUser: async(_, { id }, { req }) => {
      try {
        requireRole(req, ADMIN_ROLES)
        const user = await User.findById(id)
        if (!user) throw new Error('User does not exist')
        await user.deleteOne()
        await recordAuditLog({
          req,
          action: 'DELETE_USER',
          targetType: 'User',
          targetId: id,
          changes: redactUser(user._doc)
        })
        return transformUser(user)
      } catch (err) {
        console.log(err)
        throw err
      }
    },
    updateUser: async(_, args, { req, res }) => {
      console.log('Update user: ', args.updateUserInput, req.userId)
      if (!req.isAuth) {
        throw new Error('Unauthenticated!')
      }
      const user = await User.findById(req.userId)
      if (!user) throw new Error('Please logout and login again')
      // check if phone number is already associated with another account
      if (
        !(await checkPhoneAlreadyUsed(req.userId, args.updateUserInput.phone))
      ) {
        try {
          if (args.updateUserInput.phone !== user.phone) {
            user.phoneIsVerified = args.updateUserInput.phoneIsVerified
          }
          if (args.updateUserInput.phoneIsVerified) {
            user.phoneIsVerified = args.updateUserInput.phoneIsVerified
          }
          user.name = args.updateUserInput.name
          user.phone = args.updateUserInput.phone
          const result = await user.save()
          return transformUser(result)
        } catch (err) {
          console.log(err)
          throw err
        }
      } else {
        throw new Error(
          'Phone number is already associated with another account'
        )
      }
    },
    updateNotificationStatus: async(_, args, { req, res }) => {
      console.log('updateNotificationStatus')
      try {
        const user = await User.findById(req.userId)
        if (!user) {
          throw new Error('User not found')
        }
        user.isOfferNotification = args.offerNotification
        user.isOrderNotification = args.orderNotification
        user.save()
        return transformUser(user)
      } catch (e) {
        return false
      }
    },
    addFavourite: async(_, args, { res, req }) => {
      console.log('UpdateFavourite')
      try {
        if (!req.isAuth || !args.id) {
          throw new Error('Unauthenticated!')
        }
        const user = await User.findById(req.userId)
        const checkRestaurant = await user.favourite.findIndex(
          id => id === args.id
        )
        if (checkRestaurant < 0) user.favourite.push(args.id)
        else {
          user.favourite.splice(checkRestaurant, 1)
        }
        // update favourite array
        const result = await user.save()
        return transformUser(result)
      } catch (err) {
        console.log(err)
        throw err
      }
    },
    sendOtpToEmail: async(_, args, { res, req }) => {
      try {
        rateLimitByIp('sendOtpToEmail', req, { max: 5, windowMs: 15 * 60 * 1000 })
        if (!args.email) throw new Error('Email is required')
        const email = String(args.email).toLowerCase().trim()
        await Otp.updateMany(
          { email, used: { $ne: true } },
          { $set: { used: true } }
        )
        const serverOtp = String(crypto.randomInt(100000, 1000000))
        const otpDoc = new Otp({
          email,
          otpHash: hashOtp(serverOtp),
          purpose: 'email',
          expiresAt: new Date(Date.now() + 15 * 60 * 1000),
          used: false
        })
        await otpDoc.save()
        const resetPasswordTemp = await resetPasswordTemplate(serverOtp)
        const attachment = path.join(
          __dirname,
          '../../public/assets/tempImages/btb.png'
        )
        sendEmail(
          email,
          'OTP to confirm email',
          'OTP to confirm email address',
          resetPasswordTemp,
          attachment
        )
        return {
          result: true
        }
      } catch (err) {
        console.log(err)
        throw err
      }
    },
    sendOtpToPhoneNumber: async(_, args, { res, req }) => {
      try {
        rateLimitByIp('sendOtpToPhoneNumber', req, { max: 5, windowMs: 15 * 60 * 1000 })
        if (!args.phone) throw new Error('Phone is required')
        const phone = String(args.phone).trim()
        await Otp.updateMany(
          { phone, used: { $ne: true } },
          { $set: { used: true } }
        )
        const serverOtp = String(crypto.randomInt(100000, 1000000))
        const otpDoc = new Otp({
          phone,
          otpHash: hashOtp(serverOtp),
          purpose: 'phone',
          expiresAt: new Date(Date.now() + 15 * 60 * 1000),
          used: false
        })
        await otpDoc.save()
        const configuration = await Configuration.findOne()
        if (!configuration?.skipMobileVerification) {
          sendOtpToPhone(
            phone,
            `Your BTB phone verfication code is: ${serverOtp}`
          )
        }
        return {
          result: true
        }
      } catch (err) {
        console.log(err)
        throw err
      }
    },
    verifyOtp: async(_, { otp, email, phone }, { req }) => {
      try {
        rateLimitByIp('verifyOtp', req, { max: 10, windowMs: 15 * 60 * 1000 })
        if (!otp || (!email && !phone)) {
          return { result: false }
        }
        const targetHash = hashOtp(String(otp).trim())
        const query = {
          used: { $ne: true },
          expiresAt: { $gt: new Date() },
          ...(email
            ? { email: String(email).toLowerCase().trim() }
            : { phone: String(phone).trim() })
        }
        const otpDoc = await Otp.findOne(query).sort({ createdAt: -1 })
        if (otpDoc && otpDoc.otpHash && safeHexEqual(otpDoc.otpHash, targetHash)) {
          otpDoc.verifiedAt = new Date()
          await otpDoc.save()
          return { result: true }
        }
        if (email) {
          const normalizedEmail = String(email).toLowerCase().trim()
          const user =
            (await User.findOne({ email: normalizedEmail })) ||
            (await User.findOne({ email: String(email).trim() }))
          if (user) {
            const reset = await Reset.findOne({
              user: user._id,
              used: { $ne: true },
              expiresAt: { $gt: new Date() }
            }).sort({ createdAt: -1 })
            if (reset && reset.otpHash && safeHexEqual(reset.otpHash, targetHash)) {
              return { result: true }
            }
          }
        }
        return { result: false }
      } catch (err) {
        console.log(err)
        throw err
      }
    }
  }
}
