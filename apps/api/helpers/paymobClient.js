const crypto = require('crypto')
const axios = require('axios')
const config = require('../config')

const PAYMOB_HMAC_FIELDS = [
  'amount_cents',
  'created_at',
  'currency',
  'error_occured',
  'has_parent_transaction',
  'id',
  'integration_id',
  'is_3d_secure',
  'is_auth',
  'is_capture',
  'is_refunded',
  'is_standalone_payment',
  'is_voided',
  'order.id',
  'owner',
  'pending',
  'source_data.pan',
  'source_data.sub_type',
  'source_data.type',
  'success'
]

const getHmacFieldValue = (obj, field) => {
  if (!obj || typeof obj !== 'object') return ''
  if (Object.prototype.hasOwnProperty.call(obj, field)) {
    const direct = obj[field]
    if (direct === null || direct === undefined) return ''
    if (typeof direct === 'boolean') return direct ? 'true' : 'false'
    return String(direct)
  }
  if (field === 'order.id' && obj.order !== undefined && typeof obj.order !== 'object') {
    return obj.order === null ? '' : String(obj.order)
  }
  const parts = field.split('.')
  let cur = obj
  for (const part of parts) {
    if (cur === null || cur === undefined || typeof cur !== 'object') {
      return ''
    }
    cur = cur[part]
  }
  if (cur === null || cur === undefined) return ''
  if (typeof cur === 'boolean') return cur ? 'true' : 'false'
  return String(cur)
}

const extractPaymobHmacString = obj => {
  return PAYMOB_HMAC_FIELDS.map(field => getHmacFieldValue(obj, field)).join('')
}

const computePaymobHmac = (obj, secret = config.PAYMOB_HMAC_SECRET) => {
  if (!secret) {
    throw new Error('PAYMOB_HMAC_SECRET is not configured')
  }
  const concatenated = extractPaymobHmacString(obj)
  return crypto
    .createHmac('sha512', secret)
    .update(concatenated, 'utf8')
    .digest('hex')
    .toLowerCase()
}

const verifyPaymobHmac = (
  obj,
  receivedHmac,
  secret = config.PAYMOB_HMAC_SECRET
) => {
  if (!obj || !receivedHmac || !secret) return false
  const expected = computePaymobHmac(obj, secret)
  const actual = String(receivedHmac).trim().toLowerCase()
  const a = Buffer.from(expected, 'utf8')
  const b = Buffer.from(actual, 'utf8')
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

const splitName = fullName => {
  const cleaned = String(fullName || '').trim()
  if (!cleaned) return { firstName: 'Customer', lastName: 'NA' }
  const parts = cleaned.split(/\s+/)
  return {
    firstName: parts[0] || 'Customer',
    lastName: parts.slice(1).join(' ') || 'NA'
  }
}

const buildPaymobIntentionPayload = ({
  order,
  user = null,
  integrationIds = config.PAYMOB_INTEGRATION_IDS,
  notificationUrl,
  redirectionUrl
}) => {
  const amountCents = Math.round(Number(order?.orderAmount || 0) * 100)
  if (!(amountCents > 0)) {
    throw new Error('Paymob order amount must be greater than zero')
  }
  const { firstName, lastName } = splitName(user?.name || order?.customerName)
  const billingPhone =
    user?.phone || order?.customerPhone || '+201000000000'
  const billingEmail = user?.email || 'customer@btb.invalid'
  const addressText =
    order?.deliveryAddress?.deliveryAddress || 'Cairo, Egypt'

  const payload = {
    amount: amountCents,
    currency: order?.currency || 'EGP',
    payment_methods: Array.isArray(integrationIds) ? integrationIds : [],
    items: [
      {
        name: `Order ${order?.orderId || 'BTB'}`,
        amount: amountCents,
        description: `Noodle order ${order?.orderId || ''}`.trim(),
        quantity: 1
      }
    ],
    billing_data: {
      apartment: 'NA',
      first_name: firstName,
      last_name: lastName,
      street: addressText.slice(0, 120),
      building: 'NA',
      phone_number: billingPhone,
      country: 'EG',
      email: billingEmail,
      floor: 'NA',
      state: 'Cairo',
      city: 'Cairo'
    },
    special_reference: order?.orderId
  }

  if (notificationUrl) payload.notification_url = notificationUrl
  if (redirectionUrl) payload.redirection_url = redirectionUrl
  return payload
}

const createPaymobClient = ({
  baseUrl = config.PAYMOB_BASE_URL,
  secretKey = config.PAYMOB_SECRET_KEY,
  publicKey = config.PAYMOB_PUBLIC_KEY,
  httpClient = axios
} = {}) => {
  const root = String(baseUrl || 'https://accept.paymob.com').replace(
    /\/+$/,
    ''
  )

  const assertConfigured = () => {
    if (!secretKey) {
      throw new Error('PAYMOB_SECRET_KEY is not configured')
    }
  }

  return {
    createIntention: async payload => {
      assertConfigured()
      const res = await httpClient.post(`${root}/v1/intention/`, payload, {
        headers: {
          Authorization: `Token ${secretKey}`,
          'Content-Type': 'application/json'
        },
        timeout: 15000
      })
      const data = res.data || {}
      const clientSecret = data.client_secret || null
      const checkoutUrl =
        publicKey && clientSecret
          ? `${root}/unifiedcheckout/?publicKey=${encodeURIComponent(
              publicKey
            )}&clientSecret=${encodeURIComponent(clientSecret)}`
          : null
      return {
        id: data.id || null,
        client_secret: clientSecret,
        checkoutUrl,
        raw: data
      }
    },

    refundTransaction: async({ transactionId, amountCents }) => {
      assertConfigured()
      if (!transactionId) {
        throw new Error('Paymob transactionId is required for refund')
      }
      const res = await httpClient.post(
        `${root}/api/acceptance/void_refund/refund`,
        {
          transaction_id: String(transactionId),
          amount_cents: Math.round(Number(amountCents))
        },
        {
          headers: {
            Authorization: `Token ${secretKey}`,
            'Content-Type': 'application/json'
          },
          timeout: 15000
        }
      )
      return res.data || {}
    },

    voidTransaction: async({ transactionId }) => {
      assertConfigured()
      if (!transactionId) {
        throw new Error('Paymob transactionId is required for void')
      }
      const res = await httpClient.post(
        `${root}/api/acceptance/void_refund/void`,
        {
          transaction_id: String(transactionId)
        },
        {
          headers: {
            Authorization: `Token ${secretKey}`,
            'Content-Type': 'application/json'
          },
          timeout: 15000
        }
      )
      return res.data || {}
    }
  }
}

module.exports = {
  PAYMOB_HMAC_FIELDS,
  extractPaymobHmacString,
  computePaymobHmac,
  verifyPaymobHmac,
  buildPaymobIntentionPayload,
  createPaymobClient
}
