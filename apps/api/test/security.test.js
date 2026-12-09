const test = require('node:test')
const assert = require('node:assert/strict')
const bcrypt = require('bcryptjs')
const { parse, validate, buildSchema } = require('graphql')

process.env.NODE_ENV = 'development'
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-security-secret'
process.env.ERPNEXT_SYNC_ENABLED = 'false'
process.env.SUPPORT_WATCHERS_ENABLED = 'false'

const sentEmails = []
const emailPath = require.resolve('../helpers/email')
require.cache[emailPath] = {
  id: emailPath,
  filename: emailPath,
  loaded: true,
  exports: {
    sendEmail: (to, subject, text, html) => {
      sentEmails.push({ to, subject, text, html })
    }
  }
}

const configResolver = require('../graphql/resolvers/configuration')
const authResolver = require('../graphql/resolvers/auth')
const userResolver = require('../graphql/resolvers/user')
const taxationResolver = require('../graphql/resolvers/taxation')
const offerResolver = require('../graphql/resolvers/offer')
const sectionResolver = require('../graphql/resolvers/section')
const Configuration = require('../models/configuration')
const User = require('../models/user')
const Owner = require('../models/owner')
const Reset = require('../models/reset')
const Otp = require('../models/otp')
const { getClientIp } = require('../helpers/rateLimit')
const { createDepthLimitRule } = require('../helpers/graphqlDepthLimit')

test('configuration: strips private secrets for unauthenticated and USER callers, preserves for ADMIN', async t => {
  const origFindOne = Configuration.findOne
  t.after(() => {
    Configuration.findOne = origFindOne
  })

  Configuration.findOne = async() => ({
    id: 'cfg-1',
    _doc: {
      currency: 'EGP',
      currencySymbol: 'EGP',
      publishableKey: 'pk_live_pub',
      secretKey: 'sk_live_SECRET',
      clientId: 'pp_client',
      clientSecret: 'pp_SECRET',
      password: 'smtp_SECRET_password',
      twilioAccountSid: 'AC_SECRET',
      twilioAuthToken: 'tw_SECRET',
      sendGridApiKey: 'SG.SECRET',
      sendGridPassword: 'sg_SECRET_password',
      cloudinaryApiKey: 'cld_SECRET',
      apiSentryUrl: 'https://secret@sentry.io/1',
      testOtp: '999999'
    }
  })

  const anonCfg = await configResolver.Query.configuration(null, {}, { req: { isAuth: false } })
  assert.equal(anonCfg.currency, 'EGP')
  assert.equal(anonCfg.publishableKey, 'pk_live_pub')
  assert.equal(anonCfg.secretKey, '')
  assert.equal(anonCfg.clientSecret, '')
  assert.equal(anonCfg.password, '')
  assert.equal(anonCfg.twilioAuthToken, '')
  assert.equal(anonCfg.sendGridApiKey, '')
  assert.equal(anonCfg.cloudinaryApiKey, '')
  assert.equal(anonCfg.testOtp, '')

  const userCfg = await configResolver.Query.configuration(null, {}, { req: { isAuth: true, userType: 'USER' } })
  assert.equal(userCfg.secretKey, '')
  assert.equal(userCfg.clientSecret, '')

  const adminCfg = await configResolver.Query.configuration(null, {}, { req: { isAuth: true, userType: 'ADMIN' } })
  assert.equal(adminCfg.secretKey, 'sk_live_SECRET')
  assert.equal(adminCfg.clientSecret, 'pp_SECRET')
  assert.equal(adminCfg.sendGridApiKey, 'SG.SECRET')
})

test('auth.resetPassword & forgotPassword: requires valid server-issued OTP and blocks replay', async t => {
  const origUserFindOne = User.findOne
  const origUserSave = User.prototype.save
  const origResetUpdateMany = Reset.updateMany
  const origResetFindOne = Reset.findOne
  const origResetSave = Reset.prototype.save
  const origOtpFindOne = Otp.findOne
  t.after(() => {
    User.findOne = origUserFindOne
    User.prototype.save = origUserSave
    Reset.updateMany = origResetUpdateMany
    Reset.findOne = origResetFindOne
    Reset.prototype.save = origResetSave
    Otp.findOne = origOtpFindOne
  })

  sentEmails.length = 0
  let storedReset = null
  const fakeUser = {
    _id: 'u-reset-1',
    id: 'u-reset-1',
    email: 'victim@example.com',
    password: 'old-password-hash',
    save: async function() { return this }
  }

  User.findOne = async({ email }) => (email === 'victim@example.com' ? fakeUser : null)
  Reset.updateMany = async() => ({ modifiedCount: 0 })
  Reset.prototype.save = async function() {
    storedReset = this
    return this
  }
  Reset.findOne = () => ({
    sort: async() => (storedReset && !storedReset.used && storedReset.expiresAt > new Date() ? storedReset : null)
  })
  Otp.findOne = () => ({
    sort: async() => null
  })

  const req = { headers: { 'x-real-ip': '198.51.100.10' } }
  // Client passes attacker-controlled otp "111111" — server must ignore it and issue its own OTP
  const forgotRes = await authResolver.Mutation.forgotPassword(
    null,
    { email: 'victim@example.com', otp: '111111' },
    { req }
  )
  assert.equal(forgotRes.result, true)
  assert.equal(sentEmails.length, 1)
  const match = (sentEmails[0].html || '').match(/\b(\d{6})\b/)
  assert.ok(match, 'server-generated 6-digit OTP was emailed')
  const serverOtp = match[1]
  assert.notEqual(serverOtp, '111111')

  // Missing OTP -> rejected
  await assert.rejects(
    () => authResolver.Mutation.resetPassword(null, { email: 'victim@example.com', password: 'NewPassword1!' }, { req }),
    /Valid reset OTP is required/
  )

  // Wrong OTP -> rejected
  await assert.rejects(
    () => authResolver.Mutation.resetPassword(null, { email: 'victim@example.com', password: 'NewPassword1!', otp: '000000' }, { req }),
    /Invalid or expired reset OTP/
  )

  // Valid server-issued OTP -> succeeds
  const resetRes = await authResolver.Mutation.resetPassword(
    null,
    { email: 'victim@example.com', password: 'NewPassword1!', otp: serverOtp },
    { req }
  )
  assert.equal(resetRes.result, true)
  assert.equal(storedReset.used, true)
  assert.equal(await bcrypt.compare('NewPassword1!', fakeUser.password), true)

  // Replay with same OTP -> rejected
  await assert.rejects(
    () => authResolver.Mutation.resetPassword(null, { email: 'victim@example.com', password: 'AnotherPassword1!', otp: serverOtp }, { req }),
    /Invalid or expired reset OTP/
  )
})

test('auth.login: rejects unverified social or invalid login types and enforces password', async t => {
  const origUserFindOne = User.findOne
  t.after(() => {
    User.findOne = origUserFindOne
  })

  const pwHash = await bcrypt.hash('CorrectPass1!', 4)
  const fakeUser = {
    id: 'u-login-1',
    _id: 'u-login-1',
    email: 'customer@example.com',
    password: pwHash,
    isActive: true,
    _doc: { _id: 'u-login-1', email: 'customer@example.com', name: 'Customer' },
    save: async function() { return this }
  }
  User.findOne = async({ email }) => (email === 'customer@example.com' ? fakeUser : null)

  const req = { headers: { 'x-real-ip': '198.51.100.20' } }

  await assert.rejects(
    () => authResolver.Mutation.login(null, { email: 'customer@example.com', type: 'google' }, { req }),
    /Verified social identity token is required/
  )

  await assert.rejects(
    () => authResolver.Mutation.login(null, { email: 'customer@example.com', type: 'apple', appleId: 'apple-123' }, { req }),
    /Verified social identity token is required/
  )

  await assert.rejects(
    () => authResolver.Mutation.login(null, { email: 'customer@example.com', type: 'bypass' }, { req }),
    /Invalid login type/
  )

  await assert.rejects(
    () => authResolver.Mutation.login(null, { email: 'customer@example.com', password: 'WrongPassword', type: 'default' }, { req }),
    /Invalid credentials/
  )

  const ok = await authResolver.Mutation.login(
    null,
    { email: 'customer@example.com', password: 'CorrectPass1!', type: 'default' },
    { req }
  )
  assert.ok(ok.token)
})

test('auth.uploadToken: enforces auth + ownership/admin and strips password hash', async t => {
  const origOwnerFindById = Owner.findById
  t.after(() => {
    Owner.findById = origOwnerFindById
  })

  Owner.findById = async id => ({
    id,
    _doc: { _id: id, email: 'vendor@example.com', password: 'hashed-secret-value', pushToken: '' },
    save: async function() { return this }
  })

  await assert.rejects(
    () => authResolver.Mutation.uploadToken(null, { id: 'owner-1', pushToken: 'tok-1' }, { req: { isAuth: false } }),
    /Unauthenticated/
  )

  await assert.rejects(
    () => authResolver.Mutation.uploadToken(null, { id: 'owner-1', pushToken: 'tok-1' }, { req: { isAuth: true, userType: 'USER', userId: 'other-user' } }),
    /Forbidden/
  )

  const selfRes = await authResolver.Mutation.uploadToken(
    null,
    { id: 'owner-1', pushToken: 'tok-1' },
    { req: { isAuth: true, userType: 'VENDOR', userId: 'owner-1' } }
  )
  assert.equal(selfRes.password, '')
  assert.equal(selfRes._id, 'owner-1')

  const adminRes = await authResolver.Mutation.uploadToken(
    null,
    { id: 'owner-1', pushToken: 'tok-2' },
    { req: { isAuth: true, userType: 'ADMIN', userId: 'admin-1' } }
  )
  assert.equal(adminRes.password, '')
})

test('admin guards: taxation, offer, and section mutations require ADMIN_ROLES', async() => {
  const unauth = { req: { isAuth: false } }
  const customer = { req: { isAuth: true, userType: 'USER', userId: 'u1' } }

  await assert.rejects(
    () => taxationResolver.Mutation.createTaxation(null, { taxationInput: { taxationCharges: 0, enabled: false } }, unauth),
    /Unauthenticated/
  )
  await assert.rejects(
    () => taxationResolver.Mutation.editTaxation(null, { taxationInput: { _id: 't1', taxationCharges: 0, enabled: false } }, customer),
    /Forbidden/
  )

  await assert.rejects(
    () => offerResolver.Mutation.createOffer(null, { offer: { name: 'Free', tag: 'x', restaurants: [] } }, unauth),
    /Unauthenticated/
  )
  await assert.rejects(
    () => offerResolver.Mutation.deleteOffer(null, { id: 'o1' }, customer),
    /Forbidden/
  )

  await assert.rejects(
    () => sectionResolver.Mutation.createSection(null, { section: { name: 'S', enabled: true, restaurants: [] } }, unauth),
    /Unauthenticated/
  )
  await assert.rejects(
    () => sectionResolver.Mutation.deleteSection(null, { id: 's1' }, customer),
    /Forbidden/
  )
})

test('rateLimit.getClientIp: prefers x-real-ip and rightmost x-forwarded-for over spoofed leftmost', () => {
  assert.equal(
    getClientIp({ headers: { 'x-real-ip': '203.0.113.5', 'x-forwarded-for': '1.2.3.4, 203.0.113.5' } }),
    '203.0.113.5'
  )
  assert.equal(
    getClientIp({ headers: { 'x-forwarded-for': '9.9.9.9, 198.51.100.77' } }),
    '198.51.100.77'
  )
})

test('graphqlDepthLimit: permits shallow queries and rejects overly deep nested queries', () => {
  const schema = buildSchema(`
    type Node {
      name: String
      child: Node
    }
    type Query {
      root: Node
    }
  `)

  const shallowDoc = parse('{ root { name child { name } } }')
  assert.equal(validate(schema, shallowDoc, [createDepthLimitRule(4)]).length, 0)

  const deepDoc = parse('{ root { child { child { child { child { name } } } } } }')
  const errors = validate(schema, deepDoc, [createDepthLimitRule(4)])
  assert.equal(errors.length, 1)
  assert.match(errors[0].message, /exceeds maximum allowed depth of 4/)
})

test('user.sendOtpToEmail + verifyOtp + auth.resetPassword: full server-side web password-recovery OTP flow', async t => {
  const origUserFindOne = User.findOne
  const origOtpUpdateMany = Otp.updateMany
  const origOtpFindOne = Otp.findOne
  const origOtpSave = Otp.prototype.save
  const origResetFindOne = Reset.findOne
  t.after(() => {
    User.findOne = origUserFindOne
    Otp.updateMany = origOtpUpdateMany
    Otp.findOne = origOtpFindOne
    Otp.prototype.save = origOtpSave
    Reset.findOne = origResetFindOne
  })

  sentEmails.length = 0
  let storedOtp = null
  const webUser = {
    _id: 'u-web-reset-1',
    id: 'u-web-reset-1',
    email: 'webuser@example.com',
    password: 'old-password',
    save: async function() { return this }
  }

  User.findOne = async({ email }) => (email === 'webuser@example.com' ? webUser : null)
  Otp.updateMany = async() => ({ modifiedCount: 0 })
  Otp.prototype.save = async function() {
    storedOtp = this
    return this
  }
  Otp.findOne = () => ({
    sort: async() => (storedOtp && !storedOtp.used && storedOtp.expiresAt > new Date() ? storedOtp : null)
  })
  Reset.findOne = () => ({
    sort: async() => null
  })

  const req = { headers: { 'x-real-ip': '198.51.100.30' } }
  const sendRes = await userResolver.Mutation.sendOtpToEmail(
    null,
    { email: 'webuser@example.com' },
    { req, res: {} }
  )
  assert.equal(sendRes.result, true)
  const match = (sentEmails[0].html || '').match(/\b(\d{6})\b/)
  assert.ok(match, 'server-generated OTP emailed')
  const serverOtp = match[1]

  const wrongVerify = await userResolver.Mutation.verifyOtp(
    null,
    { otp: '000000', email: 'webuser@example.com' },
    { req }
  )
  assert.equal(wrongVerify.result, false)

  const okVerify = await userResolver.Mutation.verifyOtp(
    null,
    { otp: serverOtp, email: 'webuser@example.com' },
    { req }
  )
  assert.equal(okVerify.result, true)
  assert.ok(storedOtp.verifiedAt)

  const resetRes = await authResolver.Mutation.resetPassword(
    null,
    { email: 'webuser@example.com', password: 'WebNewPassword1!', otp: serverOtp },
    { req }
  )
  assert.equal(resetRes.result, true)
  assert.equal(storedOtp.used, true)
  assert.equal(await bcrypt.compare('WebNewPassword1!', webUser.password), true)

  await assert.rejects(
    () => authResolver.Mutation.resetPassword(
      null,
      { email: 'webuser@example.com', password: 'AnotherPassword1!', otp: serverOtp },
      { req }
    ),
    /Invalid or expired reset OTP/
  )
})

test('auth.login: verifies Google access_token via userinfo and rejects mismatched email', async t => {
  const origFetch = global.fetch
  const origConfigFindOne = Configuration.findOne
  const origUserFindOne = User.findOne
  t.after(() => {
    global.fetch = origFetch
    Configuration.findOne = origConfigFindOne
    User.findOne = origUserFindOne
  })

  const googleUser = {
    id: 'u-google-1',
    _id: 'u-google-1',
    email: 'guser@example.com',
    isActive: true,
    _doc: { _id: 'u-google-1', email: 'guser@example.com', name: 'Google User' },
    save: async function() { return this }
  }
  Configuration.findOne = async() => ({ webClientID: 'client-id-1' })
  User.findOne = async({ email }) => (email === 'guser@example.com' ? googleUser : null)
  global.fetch = async url => {
    if (String(url).includes('/oauth2/v3/userinfo')) {
      return {
        ok: true,
        json: async() => ({ email: 'guser@example.com', email_verified: true })
      }
    }
    if (String(url).includes('/tokeninfo?access_token=')) {
      return {
        ok: true,
        json: async() => ({ aud: 'client-id-1' })
      }
    }
    return { ok: false, json: async() => ({}) }
  }

  const req = { headers: { 'x-real-ip': '198.51.100.40' } }

  await assert.rejects(
    () => authResolver.Mutation.login(
      null,
      { email: 'attacker@example.com', type: 'google', idToken: 'ya29.fake-access-token' },
      { req }
    ),
    /Google token email mismatch/
  )

  const ok = await authResolver.Mutation.login(
    null,
    { email: 'guser@example.com', type: 'google', idToken: 'ya29.valid-access-token' },
    { req }
  )
  assert.ok(ok.token)
})
