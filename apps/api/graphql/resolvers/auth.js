// apps/api/graphql/resolvers/auth.js
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const path = require('path');
const User = require('../../models/user');
const Owner = require('../../models/owner');
const Reset = require('../../models/reset');
const Otp = require('../../models/otp');
const Rider = require('../../models/rider');
const Configuration = require('../../models/configuration');
const { requireAuth, ADMIN_ROLES } = require('../../helpers/guards');
const { sign, TOKEN_EXP_SECONDS } = require('../../helpers/jwt');
const { transformUser, transformOwner } = require('./merge');
const { sendEmail } = require('../../helpers/email');
const {
  resetPasswordTemplate,
  resetPasswordText,
  signupTemplate,
} = require('../../helpers/templates');
const { v4 } = require('uuid');
const { rateLimitByIp } = require('../../helpers/rateLimit');

const ALLOWED_LOGIN_TYPES = new Set(['default', 'google', 'apple']);

const hashOtp = otp => crypto.createHash('sha256').update(String(otp)).digest('hex');

const safeHexEqual = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
};

const verifyGoogleIdToken = async (token, expectedEmail) => {
  const isJwt = String(token || '').split('.').length === 3;
  const cfg = await Configuration.findOne();
  const allowedClientIds = [cfg?.webClientID, cfg?.androidClientID, cfg?.iOSClientID, cfg?.expoClientID].filter(Boolean);

  if (isJwt) {
    const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(token)}`);
    if (!res.ok) throw new Error('Invalid Google identity token');
    const info = await res.json();
    const emailVerified = info.email_verified === true || info.email_verified === 'true';
    if (!emailVerified || !info.email) throw new Error('Google email not verified');
    if (expectedEmail && String(info.email).toLowerCase() !== String(expectedEmail).toLowerCase()) {
      throw new Error('Google token email mismatch');
    }
    if (allowedClientIds.length > 0 && !allowedClientIds.includes(info.aud)) {
      throw new Error('Google token audience mismatch');
    }
    return;
  }

  const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!userInfoRes.ok) throw new Error('Invalid Google access token');
  const info = await userInfoRes.json();
  const emailVerified = info.email_verified === true || info.email_verified === 'true';
  if (!emailVerified || !info.email) throw new Error('Google email not verified');
  if (expectedEmail && String(info.email).toLowerCase() !== String(expectedEmail).toLowerCase()) {
    throw new Error('Google token email mismatch');
  }
  if (allowedClientIds.length > 0) {
    const tiRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(token)}`);
    if (!tiRes.ok) throw new Error('Invalid Google token metadata');
    const ti = await tiRes.json();
    if (!allowedClientIds.includes(ti.aud || ti.azp)) {
      throw new Error('Google token audience mismatch');
    }
  }
};

module.exports = {
  Mutation: {
    vendorResetPassword: async (_, args, { req }) => {
      console.log('Change Passsword!');
      if (!req.isAuth) {
        throw new Error('Unauthenticated!');
      }
      try {
        const owner = await Owner.findById(req.userId);
        if (!owner) {
          throw new Error('Something went wrong. Contact Support!');
        }
        const isEqual = await bcrypt.compare(args.oldPassword, owner.password);
        if (!isEqual) {
          throw new Error('Invalid credentials!');
        }

        const hashedPassword = await bcrypt.hash(args.newPassword, 12);
        owner.password = hashedPassword;
        await owner.save();
        return true;
      } catch (error) {
        throw error;
      }
    },

    ownerLogin: async (_, { email, password }, { req }) => {
      rateLimitByIp('ownerLogin', req, { max: 10, windowMs: 15 * 60 * 1000 });
      const owner = await Owner.findOne({ email });
      if (!owner) {
        throw new Error('User does not exist!');
      }
      if (owner.isActive === false) {
        throw new Error('This account has been deactivated.');
      }
      const isEqual = await bcrypt.compare(password, owner.password);
      if (!isEqual) {
        throw new Error('Invalid credentials!');
      }

      // Use centralized JWT helper (reads JWT_SECRET/JWT_EXPIRES_IN)
      const token = sign({
        userId: owner.id,
        email: owner.email,
        userType: owner.userType || 'VENDOR',
      });

      const result = await transformOwner(owner);
      return { ...result,name: owner.name || result.name || '', token, tokenExpiration: TOKEN_EXP_SECONDS };
    },
    // Add this inside Mutation in apps/api/graphql/resolvers/auth.js

adminLogin: async (_, { email, password }, { req }) => {
  rateLimitByIp('adminLogin', req, { max: 10, windowMs: 15 * 60 * 1000 });
  // Try finding an ADMIN in Owner first (most common in this codebase)
  let admin =
    (await Owner.findOne({ email, userType: 'ADMIN' })) ||
    (await User.findOne({ email, userType: 'ADMIN' })); // fallback: some projects store admin in User

  if (!admin) {
    throw new Error('Admin does not exist!');
  }

  // Password check (Owner/User both store hashed passwords in this repo)
  const isEqual = await require('bcryptjs').compare(password, admin.password);
  if (!isEqual) {
    throw new Error('Invalid credentials!');
  }

  // Sign with centralized helper (reads JWT_SECRET / JWT_EXPIRES_IN)
  const token = require('../../helpers/jwt').sign({
    userId: admin.id,
    email: admin.email,
    userType: 'ADMIN',
  });

  // Admin GraphQL type wants: userId, email, name, token
  return { token, userId: admin.id, email: admin.email, name: 'Admin' };

},

    login: async (
      _,
      { appleId, email, password, type, name, notificationToken, idToken },
      { req }
    ) => {
      rateLimitByIp('login', req, { max: 10, windowMs: 15 * 60 * 1000 });
      if (!ALLOWED_LOGIN_TYPES.has(type)) {
        throw new Error('Invalid login type');
      }

      if (type === 'google' || type === 'apple') {
        if (process.env.ALLOW_UNVERIFIED_SOCIAL_LOGIN !== 'true') {
          if (type === 'google' && idToken) {
            await verifyGoogleIdToken(idToken, email);
          } else {
            throw new Error('Verified social identity token is required');
          }
        }
      }

      let isNewUser = false;

      let user = appleId
        ? await User.findOne({ appleId })
        : await User.findOne({ email });

      if (!user && appleId && type === 'apple') {
        isNewUser = true;
        user = new User({
          appleId,
          email,
          name,
          notificationToken,
          isOrderNotification: !!notificationToken,
          isOfferNotification: !!notificationToken,
          userType: 'apple',
          emailIsVerified: true,
        });
      }

      if (!user && type === 'google') {
        isNewUser = true;
        user = new User({
          email,
          name,
          notificationToken,
          isOrderNotification: !!notificationToken,
          isOfferNotification: !!notificationToken,
          userType: 'google',
          emailIsVerified: true,
        });
      }

      if (!user) {
        user = await User.findOne({ phone: email });
        if (!user) throw new Error('User does not exist!');
      }

      if (type === 'default') {
        if (!password || !user.password) {
          throw new Error('Invalid credentials!');
        }
        const isEqual = await bcrypt.compare(password, user.password);
        if (!isEqual) {
          throw new Error('Invalid credentials!');
        }
      }

      if (user.isActive === false || (user.status && user.status !== 'active')) {
        throw new Error('This account has been deactivated.');
      }

      user.notificationToken = notificationToken;
      user.lastLogin = new Date();
      const result = await user.save();

      const token = sign({
        userId: result.id,
        email: result.email || result.appleId,
        userType: 'USER',
      });

      if (isNewUser) {
        const attachment = path.join(
          __dirname,
          '../../public/assets/tempImages/btb.png'
        );
        const signupTemp = await signupTemplate({
          email: result.name,
          password: '',
        });
        sendEmail(result.email, 'Account Creation', '', signupTemp, attachment);
      }

      return {
        ...result._doc,
        email: result.email || result.appleId,
        userId: result.id,
        token,
        tokenExpiration: TOKEN_EXP_SECONDS, // <-- was 1, now correct
        isNewUser,
      };
    },

    riderLogin: async (_, args, { req }) => {
      rateLimitByIp('riderLogin', req, { max: 10, windowMs: 15 * 60 * 1000 });
      const rider = await Rider.findOne({ username: args.username });
      if (!rider) throw new Error('Invalid credentials');

      // Security: riders used to be stored/compared as plaintext passwords.
      // A migration script bcrypt-hashes existing riders in place, but this
      // stays as a permanent safety net for any stragglers - hashed
      // passwords are compared with bcrypt, and a legacy plaintext match
      // gets transparently upgraded to a hash on successful login.
      const isBcryptHash = /^\$2[aby]\$/.test(rider.password || '');
      let isEqual;
      if (isBcryptHash) {
        isEqual = await bcrypt.compare(args.password, rider.password);
      } else {
        isEqual = rider.password === args.password;
        if (isEqual) {
          rider.password = await bcrypt.hash(args.password, 12);
        }
      }
      if (!isEqual) {
        throw new Error('Invalid credentials');
      }

      rider.notificationToken = args.notificationToken;
      await rider.save();

      const token = sign({
        userId: rider.id,
        email: rider.username,
        userType: 'RIDER',
      });

      return { ...rider._doc, email: rider.username, password: '', userId: rider.id, token, tokenExpiration: TOKEN_EXP_SECONDS };
    },

    pushToken: async (_, args, { req }) => {
      if (!req.isAuth) throw new Error('Unauthenticated');
      try {
        console.log(args.token);
        const user = await User.findById(req.userId);
        user.notificationToken = args.token;
        await user.save();

        return transformUser(user);
      } catch (err) {
        throw err;
      }
    },

    forgotPassword: async (_, { email }, { req }) => {
      rateLimitByIp('forgotPassword', req, { max: 5, windowMs: 15 * 60 * 1000 });
      const user = await User.findOne({ email });
      if (!user) {
        throw new Error('User does not exist!');
      }

      await Reset.updateMany(
        { user: user._id, used: { $ne: true } },
        { $set: { used: true } }
      );

      // Server always generates OTP rather than trusting client-supplied values
      const serverOtp = String(crypto.randomInt(100000, 1000000));
      const token = v4();
      const reset = new Reset({
        user: user.id,
        token,
        otpHash: hashOtp(serverOtp),
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
        used: false,
      });

      await reset.save();
      const resetPasswordTemp = await resetPasswordTemplate(serverOtp);
      const resetPasswordTxt = resetPasswordText(serverOtp);
      const attachment = path.join(
        __dirname,
        '../../public/assets/tempImages/btb.png'
      );
      sendEmail(
        user.email,
        'Forgot Password',
        resetPasswordTxt,
        resetPasswordTemp,
        attachment
      );

      return { result: true };
    },

    resetPassword: async (_, { password, email, otp }, { req }) => {
      rateLimitByIp('resetPassword', req, { max: 5, windowMs: 15 * 60 * 1000 });
      if (!otp || typeof otp !== 'string') {
        throw new Error('Valid reset OTP is required');
      }
      if (!password || String(password).length < 6) {
        throw new Error('Password must be at least 6 characters');
      }

      const normalizedEmail = String(email).toLowerCase().trim();
      const user =
        (await User.findOne({ email })) ||
        (await User.findOne({ email: normalizedEmail }));
      if (!user) {
        throw new Error('Invalid or expired reset OTP');
      }

      const otpHash = hashOtp(otp.trim());
      let matchedDoc = await Reset.findOne({
        user: user._id,
        used: { $ne: true },
        expiresAt: { $gt: new Date() },
      }).sort({ createdAt: -1 });

      if (!matchedDoc || !matchedDoc.otpHash || !safeHexEqual(matchedDoc.otpHash, otpHash)) {
        const otpDoc = await Otp.findOne({
          email: normalizedEmail,
          used: { $ne: true },
          expiresAt: { $gt: new Date() },
        }).sort({ createdAt: -1 });
        if (otpDoc && otpDoc.otpHash && safeHexEqual(otpDoc.otpHash, otpHash)) {
          matchedDoc = otpDoc;
        } else {
          matchedDoc = null;
        }
      }

      if (!matchedDoc) {
        throw new Error('Invalid or expired reset OTP');
      }

      matchedDoc.used = true;
      await matchedDoc.save();

      const hashedPassword = await bcrypt.hash(password, 12);
      user.password = hashedPassword;
      await user.save();

      return { result: true };
    },

    changePassword: async (_, { oldPassword, newPassword }, { req }) => {
      try {
        if (!req.isAuth) throw new Error('Unauthenticated');
        rateLimitByIp('changePassword', req, { max: 10, windowMs: 15 * 60 * 1000 });
        const user = await User.findById(req.userId);
        if (!user) {
          throw new Error('User not found');
        }
        const isEqual = await bcrypt.compare(oldPassword, user.password);
        if (!isEqual) {
          throw new Error('Invalid credentials!');
        }
        const hashedPassword = await bcrypt.hash(newPassword, 12);
        user.password = hashedPassword;
        await user.save();
        return true;
      } catch (e) {
        return false;
      }
    },

    uploadToken: async (_, args, { req }) => {
      requireAuth(req);
      const isAdmin = ADMIN_ROLES.has(req.userType || '');
      if (!isAdmin && String(req.userId) !== String(args.id)) {
        throw new Error('Forbidden');
      }
      const user = await Owner.findById(args.id);
      if (!user) {
        throw new Error('User not found');
      }
      user.pushToken = args.pushToken;
      const result = await user.save();
      return {
        ...result._doc,
        _id: result.id,
        password: '',
      };
    },
  },
};