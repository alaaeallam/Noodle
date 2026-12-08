const crypto = require('crypto')
const axios = require('axios')
const config = require('../config')

const computeChatwootIdentityHash = (
  identifier,
  secret = config.CHATWOOT_HMAC_SECRET
) => {
  if (!identifier) {
    throw new Error('Chatwoot identifier is required')
  }
  if (!secret) {
    throw new Error('CHATWOOT_HMAC_SECRET is not configured')
  }
  return crypto
    .createHmac('sha256', secret)
    .update(String(identifier))
    .digest('hex')
}

const signWebhookPayload = (rawBody, secret) => {
  return crypto.createHmac('sha256', secret).update(rawBody).digest('hex')
}

const emitSupportAlert = async({
  type,
  orderId = null,
  orderMongoId = null,
  customerPhone = null,
  restaurantId = null,
  riderId = null,
  payload = {},
  webhookUrl = config.SUPPORT_WEBHOOK_URL,
  webhookSecret = config.SUPPORT_WEBHOOK_SECRET,
  httpClient = axios
}) => {
  if (!webhookUrl) {
    return {
      sent: false,
      skipped: true,
      reason: 'SUPPORT_WEBHOOK_URL not configured'
    }
  }

  const body = {
    type,
    orderId,
    orderMongoId: orderMongoId ? String(orderMongoId) : null,
    customerPhone: customerPhone || null,
    restaurantId: restaurantId ? String(restaurantId) : null,
    riderId: riderId ? String(riderId) : null,
    payload,
    timestamp: new Date().toISOString()
  }

  const headers = {
    'Content-Type': 'application/json'
  }
  if (webhookSecret) {
    const rawBody = JSON.stringify(body)
    headers['X-Noodle-Signature'] = `sha256=${signWebhookPayload(rawBody, webhookSecret)}`
  }

  try {
    await httpClient.post(webhookUrl, body, {
      headers,
      timeout: 5000
    })
    return { sent: true, skipped: false }
  } catch (err) {
    console.error(`[supportNotifier] Failed to emit ${type}:`, err.message)
    return { sent: false, skipped: false, error: err.message }
  }
}

module.exports = {
  computeChatwootIdentityHash,
  signWebhookPayload,
  emitSupportAlert
}
