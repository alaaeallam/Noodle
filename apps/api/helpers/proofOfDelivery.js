const crypto = require('crypto')
const config = require('../config')

const generateDeliveryOtp = () => {
  return String(crypto.randomInt(1000, 10000))
}

const attachDeliveryOtp = (
  order,
  { required = config.POD_OTP_REQUIRED } = {}
) => {
  if (!order || order.isPickedUp || order.orderSource === 'POS') {
    return null
  }
  const existing = order.proofOfDelivery || {}
  const otpCode = existing.otpCode || generateDeliveryOtp()
  order.proofOfDelivery = {
    otpCode,
    otpRequired: Boolean(existing.otpRequired || required),
    verifiedAt: existing.verifiedAt || null,
    verifiedBy: existing.verifiedBy || null,
    photoUrl: existing.photoUrl || null,
    note: existing.note || null
  }
  return order.proofOfDelivery
}

const constantTimeOtpEqual = (provided, expected) => {
  const a = Buffer.from(String(provided || '').trim(), 'utf8')
  const b = Buffer.from(String(expected || '').trim(), 'utf8')
  if (a.length === 0 || a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

const verifyProofOfDelivery = (
  order,
  {
    otpCode,
    photoUrl = null,
    note = null,
    actorId = null,
    forceRequired = config.POD_OTP_REQUIRED
  } = {}
) => {
  if (!order) {
    throw new Error('Order is required')
  }
  const isExempt = Boolean(order.isPickedUp || order.orderSource === 'POS')
  const existing = order.proofOfDelivery || {}
  const mustCheckOtp =
    !isExempt && Boolean(forceRequired || existing.otpRequired)

  if (mustCheckOtp) {
    if (!existing.otpCode || !constantTimeOtpEqual(otpCode, existing.otpCode)) {
      throw new Error('Invalid or missing delivery OTP')
    }
  }

  order.proofOfDelivery = {
    otpCode: existing.otpCode || null,
    otpRequired: Boolean(existing.otpRequired || forceRequired),
    verifiedAt: new Date(),
    verifiedBy: actorId ? String(actorId) : existing.verifiedBy || null,
    photoUrl: photoUrl || existing.photoUrl || null,
    note: note || existing.note || null
  }

  return order.proofOfDelivery
}

module.exports = {
  generateDeliveryOtp,
  attachDeliveryOtp,
  verifyProofOfDelivery
}
