const express = require('express')
const router = express.Router()
const Paymob = require('../models/paymob')
const Order = require('../models/order')
const User = require('../models/user')
const Restaurant = require('../models/restaurant')
const Zone = require('../models/zone')
const config = require('../config')
const { sendEmail } = require('../helpers/email')
const { sendNotification } = require('../helpers/utilities')
const { placeOrderTemplate } = require('../helpers/templates')
const { sendNotificationToRestaurant } = require('../helpers/notifications')
const {
  pubsub,
  publishToDashboard,
  publishToDispatcher,
  ORDER_STATUS_CHANGED
} = require('../helpers/pubsub')
const { transformOrder } = require('../graphql/resolvers/merge')
const {
  sendNotificationToCustomerWeb
} = require('../helpers/firebase-web-notifications')
const {
  verifyPaymobHmac,
  buildPaymobIntentionPayload,
  createPaymobClient
} = require('../helpers/paymobClient')
const { recordIntegrationEvent } = require('../queue/erpSync')
const { recordAuditLog } = require('../helpers/auditLog')

const buildServerRoot = req => {
  const configured = (config.SERVER_URL || '').replace(/\/+$/, '')
  if (configured) return configured
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https'
  const host = req.get ? req.get('host') : req.headers.host
  return host ? `${proto}://${host}` : ''
}

const handleCompletedPaymobPayment = async({
  paymobOrder,
  txObj = null,
  OrderModel = Order,
  RestaurantModel = Restaurant,
  ZoneModel = Zone,
  UserModel = User,
  notify = true
}) => {
  if (!paymobOrder) {
    throw new Error('Paymob checkout order not found')
  }

  const existingOrder = await OrderModel.findOne({
    orderId: paymobOrder.orderId
  })
  if (existingOrder) {
    return existingOrder
  }

  const restaurant = await RestaurantModel.findById(paymobOrder.restaurant)
  if (!restaurant) {
    throw new Error('Restaurant not found')
  }

  let zone = paymobOrder.zone ? await ZoneModel.findById(paymobOrder.zone) : null
  if (!zone && restaurant.location) {
    zone = await ZoneModel.findOne({
      isActive: true,
      location: {
        $geoIntersects: { $geometry: restaurant.location }
      }
    })
  }
  if (!zone) {
    throw new Error('Delivery zone not found')
  }

  const txId = txObj?.id ? String(txObj.id) : paymobOrder.paymobTransactionId || null
  const paymobOrdId = txObj?.order?.id
    ? String(txObj.order.id)
    : paymobOrder.paymobOrderId || null

  const orderDoc = new OrderModel({
    zone: zone._id || paymobOrder.zone,
    restaurant: paymobOrder.restaurant,
    user: paymobOrder.user,
    items: paymobOrder.items,
    deliveryAddress: paymobOrder.deliveryAddress,
    orderId: paymobOrder.orderId,
    orderStatus: 'PENDING',
    paymentMethod: 'PAYMOB',
    paymentStatus: 'PAID',
    paidAmount: paymobOrder.orderAmount,
    itemsSubtotal: paymobOrder.itemsSubtotal,
    discountAmount: paymobOrder.discountAmount,
    netItemsSubtotal: paymobOrder.netItemsSubtotal,
    orderAmount: paymobOrder.orderAmount,
    deliveryCharges: paymobOrder.isPickedUp ? 0 : paymobOrder.deliveryCharges,
    completionTime: new Date(
      Date.now() + Number(restaurant.deliveryTime || 30) * 60 * 1000
    ),
    tipping: paymobOrder.tipping,
    taxRate: paymobOrder.taxRate,
    taxationAmount: paymobOrder.taxationAmount,
    commissionRate: paymobOrder.commissionRate,
    currency: paymobOrder.currency || 'EGP',
    coupon: paymobOrder.coupon,
    orderDate: paymobOrder.orderDate,
    isPickedUp: paymobOrder.isPickedUp,
    expectedTime: paymobOrder.expectedTime,
    paymentGateway: {
      provider: 'PAYMOB',
      intentionId: paymobOrder.paymobIntentionId || null,
      transactionId: txId,
      refundId: null,
      refundedAt: null
    },
    statusHistory: [
      {
        status: 'PENDING',
        actorType: 'USER',
        actorId: paymobOrder.user ? String(paymobOrder.user) : null,
        reason: null,
        at: new Date()
      }
    ]
  })

  let result
  try {
    result = await orderDoc.save()
  } catch (err) {
    if (err && err.code === 11000) {
      const dup = await OrderModel.findOne({ orderId: paymobOrder.orderId })
      if (dup) return dup
    }
    throw err
  }

  paymobOrder.gatewayStatus = 'PAID'
  paymobOrder.paymentStatus = 'PAID'
  if (txId) paymobOrder.paymobTransactionId = txId
  if (paymobOrdId) paymobOrder.paymobOrderId = paymobOrdId
  paymobOrder.paidAt = new Date()
  await paymobOrder.save()

  if (notify) {
    try {
      const transformedOrder = await transformOrder(result)
      const user = paymobOrder.user
        ? await UserModel.findById(paymobOrder.user)
        : null
      if (user) {
        const currencySym = result.currency || 'EGP'
        const tpl = await placeOrderTemplate([
          result.orderId,
          paymobOrder.items,
          paymobOrder.isPickedUp
            ? restaurant.address
            : result.deliveryAddress?.deliveryAddress,
          `${currencySym} ${Number(paymobOrder.netItemsSubtotal || 0).toFixed(2)}`,
          `${currencySym} ${Number(result.tipping || 0).toFixed(2)}`,
          `${currencySym} ${Number(result.taxationAmount || 0).toFixed(2)}`,
          `${currencySym} ${Number(result.deliveryCharges || 0).toFixed(2)}`,
          `${currencySym} ${Number(result.orderAmount || 0).toFixed(2)}`,
          currencySym
        ])
        sendEmail(user.email, 'Order Placed', '', tpl)
        pubsub.publish(ORDER_STATUS_CHANGED, {
          orderStatusChanged: {
            userId: user.id,
            order: transformedOrder,
            origin: 'new'
          }
        })
        sendNotificationToCustomerWeb(
          user.notificationTokenWeb,
          'Order placed',
          `Order ID ${result.orderId}`
        )
      }
      publishToDashboard(result.restaurant.toString(), transformedOrder, 'new')
      publishToDispatcher(transformedOrder)
      sendNotification(result.orderId)
      sendNotificationToRestaurant(result.restaurant, result)
    } catch (notifyErr) {
      console.error('[paymob] Non-blocking notification error:', notifyErr)
    }
  }

  return result
}

const createHandleCreateIntention = (deps = {}) => async(req, res) => {
  try {
    const orderId = req.query?.id || req.query?.orderId || req.body?.orderId
    const platform = req.query?.platform || req.body?.platform || 'mobile'
    if (!orderId) {
      return res.status(400).json({ error: 'orderId is required' })
    }

    const PaymobModel = deps.PaymobModel || Paymob
    const UserModel = deps.UserModel || User
    const client = deps.paymobClient || createPaymobClient()

    if (!deps.paymobClient && !config.PAYMOB_SECRET_KEY) {
      return res.status(503).json({
        error: 'Paymob is not configured (set PAYMOB_SECRET_KEY and PAYMOB_PUBLIC_KEY)'
      })
    }

    const paymobOrder = await PaymobModel.findOne({ orderId: String(orderId) })
    if (!paymobOrder) {
      return res.status(404).json({ error: 'Paymob checkout order not found' })
    }

    const user = paymobOrder.user
      ? await UserModel.findById(paymobOrder.user)
      : null
    const serverRoot = buildServerRoot(req)
    const notificationUrl = `${serverRoot}/paymob/webhook`
    const redirectionUrl = `${serverRoot}/paymob/callback?platform=${encodeURIComponent(
      platform
    )}&orderId=${encodeURIComponent(orderId)}`

    const payload = buildPaymobIntentionPayload({
      order: paymobOrder,
      user,
      notificationUrl,
      redirectionUrl
    })

    const intention = await client.createIntention(payload)
    paymobOrder.paymobIntentionId = intention.id || paymobOrder.paymobIntentionId
    paymobOrder.paymobClientSecret =
      intention.client_secret || paymobOrder.paymobClientSecret
    await paymobOrder.save()

    if (req.method === 'GET' && intention.checkoutUrl) {
      return res.status(303).redirect(intention.checkoutUrl)
    }

    return res.json({
      ok: true,
      orderId: paymobOrder.orderId,
      intentionId: intention.id,
      clientSecret: intention.client_secret,
      checkoutUrl: intention.checkoutUrl
    })
  } catch (err) {
    console.error('[paymob] createIntention error:', err)
    return res.status(500).json({ error: err.message || 'Paymob intention failed' })
  }
}

const createHandleWebhook = (deps = {}) => async(req, res) => {
  try {
    const hmac =
      req.query?.hmac || req.headers['x-paymob-hmac'] || req.body?.hmac
    const obj = req.body?.obj || req.body
    const hmacSecret = deps.hmacSecret !== undefined
      ? deps.hmacSecret
      : config.PAYMOB_HMAC_SECRET

    if (!verifyPaymobHmac(obj, hmac, hmacSecret)) {
      return res.status(401).json({ error: 'Invalid Paymob HMAC signature' })
    }

    const PaymobModel = deps.PaymobModel || Paymob
    const OrderModel = deps.OrderModel || Order
    const recordEvent = deps.recordIntegrationEvent || recordIntegrationEvent
    const audit = deps.recordAuditLog || recordAuditLog
    const completeFn =
      deps.handleCompletedPaymobPayment || handleCompletedPaymobPayment

    const orderRef =
      obj?.order?.merchant_order_id ||
      obj?.special_reference ||
      req.body?.special_reference ||
      null
    const paymobOrderId = obj?.order?.id ? String(obj.order.id) : null
    const txId = obj?.id ? String(obj.id) : null

    if (obj?.is_refunded === true || obj?.is_voided === true) {
      const order = await OrderModel.findOne({
        $or: [
          ...(orderRef ? [{ orderId: orderRef }] : []),
          ...(txId ? [{ 'paymentGateway.transactionId': txId }] : [])
        ]
      })
      if (order) {
        order.paymentStatus = 'REFUNDED'
        order.paymentGateway = {
          ...(order.paymentGateway || {}),
          provider: 'PAYMOB',
          transactionId: txId || order.paymentGateway?.transactionId || null,
          refundId: txId,
          refundedAt: new Date()
        }
        await order.save()

        await recordEvent({
          idempotencyKey: `refund_issued:${String(order._id || order.orderId)}:${txId || 'webhook'}`,
          eventType: 'REFUND_ISSUED',
          entityType: 'Order',
          entityId: String(order._id || order.orderId),
          orderId: order.orderId,
          payload: {
            orderId: order.orderId,
            provider: 'PAYMOB',
            transactionId: txId,
            amount: Number(obj.amount_cents || 0) / 100 || order.orderAmount,
            currency: obj.currency || order.currency || 'EGP'
          }
        })
        await audit({
          actorType: 'SYSTEM',
          action: 'PAYMOB_REFUND_WEBHOOK',
          targetType: 'Order',
          targetId: String(order._id || order.orderId),
          changes: { orderId: order.orderId, txId }
        })
      }
      return res.json({ received: true, refunded: true })
    }

    const paymobOrder = await PaymobModel.findOne({
      $or: [
        ...(orderRef ? [{ orderId: orderRef }] : []),
        ...(paymobOrderId ? [{ paymobOrderId }] : [])
      ]
    })

    if (!paymobOrder) {
      return res.status(404).json({ error: 'Paymob order record not found' })
    }

    if (obj?.success === true && !obj?.pending) {
      const createdOrder = await completeFn({
        paymobOrder,
        txObj: obj,
        OrderModel,
        notify: deps.notify !== undefined ? deps.notify : true
      })
      return res.json({
        received: true,
        paid: true,
        orderId: createdOrder.orderId
      })
    }

    if (!obj?.pending && obj?.success === false) {
      paymobOrder.gatewayStatus = 'FAILED'
      if (txId) paymobOrder.paymobTransactionId = txId
      await paymobOrder.save()
    }

    return res.json({ received: true, paid: false })
  } catch (err) {
    console.error('[paymob] webhook error:', err)
    return res.status(500).json({ error: 'Webhook processing failed' })
  }
}

const createHandleCallback = (deps = {}) => async(req, res) => {
  try {
    const hmac = req.query?.hmac
    const hmacSecret = deps.hmacSecret !== undefined
      ? deps.hmacSecret
      : config.PAYMOB_HMAC_SECRET

    if (!verifyPaymobHmac(req.query, hmac, hmacSecret)) {
      return res.status(401).render('stripeFailed')
    }

    const success = String(req.query?.success) === 'true'
    const platform = req.query?.platform || 'mobile'
    if (!success) {
      if (platform === 'web' && config.WEB_URL) {
        return res.redirect((config.WEB_URL || '').replace(/\/+$/, ''))
      }
      return res.status(402).render('stripeFailed')
    }

    const orderRef = req.query?.merchant_order_id || req.query?.orderId
    const PaymobModel = deps.PaymobModel || Paymob
    const completeFn =
      deps.handleCompletedPaymobPayment || handleCompletedPaymobPayment

    let order = null
    if (orderRef) {
      const paymobOrder = await PaymobModel.findOne({ orderId: String(orderRef) })
      if (paymobOrder) {
        order = await completeFn({
          paymobOrder,
          txObj: { id: req.query?.id, order: { id: req.query?.order } },
          notify: deps.notify !== undefined ? deps.notify : true
        })
      }
    }

    if (platform === 'web' && config.WEB_URL && order) {
      const webBase = (config.WEB_URL || '').replace(/\/+$/, '')
      return res.redirect(`${webBase}/order/${order._id || order.id}/tracking`)
    }
    return res.render('stripeSuccess')
  } catch (err) {
    console.error('[paymob] callback error:', err)
    return res.sendStatus(500)
  }
}

const handleCreateIntention = createHandleCreateIntention()
const handleWebhook = createHandleWebhook()
const handleCallback = createHandleCallback()

router.get('/create-checkout-session', handleCreateIntention)
router.post('/create-intention', handleCreateIntention)
router.post('/webhook', handleWebhook)
router.get('/callback', handleCallback)

router.handlers = {
  handleCreateIntention,
  handleWebhook,
  handleCallback,
  handleCompletedPaymobPayment,
  createHandleCreateIntention,
  createHandleWebhook,
  createHandleCallback
}

module.exports = router
