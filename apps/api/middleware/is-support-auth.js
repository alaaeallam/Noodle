const crypto = require('crypto')
const config = require('../config')
const isAuthenticated = require('./is-auth')
const { ADMIN_ROLES } = require('../helpers/guards')

const normalizePhoneVariants = rawPhone => {
  if (!rawPhone || typeof rawPhone !== 'string') return []
  let cleaned = rawPhone.trim().replace(/[\s\-().]/g, '')
  if (!cleaned) return []

  if (cleaned.startsWith('00')) {
    cleaned = '+' + cleaned.slice(2)
  }

  const variants = new Set([cleaned])
  const withoutPlus = cleaned.startsWith('+') ? cleaned.slice(1) : cleaned
  variants.add(withoutPlus)
  variants.add('+' + withoutPlus)

  // Egyptian (+20 / 20 / 01xxxxxxxxx)
  if (withoutPlus.startsWith('20') && withoutPlus.length >= 11) {
    const national = withoutPlus.slice(2)
    variants.add('0' + national.replace(/^0+/, ''))
    variants.add(national)
  } else if (withoutPlus.startsWith('01') && withoutPlus.length === 11) {
    const stripped = withoutPlus.slice(1)
    variants.add('+20' + stripped)
    variants.add('20' + stripped)
  }

  // Saudi / Gulf (+966 / 966 / 05xxxxxxxx)
  if (withoutPlus.startsWith('966') && withoutPlus.length >= 11) {
    const national = withoutPlus.slice(3)
    variants.add('0' + national.replace(/^0+/, ''))
    variants.add(national)
  } else if (withoutPlus.startsWith('05') && withoutPlus.length === 10) {
    const stripped = withoutPlus.slice(1)
    variants.add('+966' + stripped)
    variants.add('966' + stripped)
  }

  return Array.from(variants).filter(Boolean)
}

const extractBearerToken = req => {
  const raw = req.headers?.authorization || req.headers?.Authorization || ''
  if (typeof raw !== 'string') return ''
  const match = raw.match(/^Bearer\s+(.+)$/i)
  const token = match ? match[1] : raw
  return String(token).trim().replace(/^"|"$/g, '')
}

const safeTokenEquals = (provided, expected) => {
  if (!provided || !expected) return false
  const bufA = Buffer.from(provided, 'utf8')
  const bufB = Buffer.from(expected, 'utf8')
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

const isSupportAuth = (req, res, next) => {
  const token = extractBearerToken(req)
  if (!token) {
    return res.status(401).json({ error: 'Unauthenticated' })
  }

  if (config.SUPPORT_API_TOKEN && safeTokenEquals(token, config.SUPPORT_API_TOKEN)) {
    const agentHeader = req.headers?.['x-support-agent']
    req.supportActor = {
      actorType: 'SUPPORT_BOT',
      actorId: agentHeader ? String(agentHeader) : 'support-bot'
    }
    req.isAuth = true
    req.userType = 'SUPPORT_BOT'
    req.userId = null
    return next()
  }

  const auth = isAuthenticated(req)
  if (!auth.isAuth) {
    return res.status(401).json({ error: 'Unauthenticated' })
  }
  if (!ADMIN_ROLES.has(auth.userType || '')) {
    return res.status(403).json({ error: 'Forbidden' })
  }

  req.supportActor = {
    actorType: auth.userType,
    actorId: auth.userId
  }
  req.isAuth = true
  req.userType = auth.userType
  req.userId = auth.userId
  return next()
}

module.exports = {
  isSupportAuth,
  normalizePhoneVariants
}
