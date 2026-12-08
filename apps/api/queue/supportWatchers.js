const Queue = require('bull')
const config = require('../config')
const Order = require('../models/order')
const StripeModel = require('../models/stripe')
const User = require('../models/user')
const { emitSupportAlert } = require('../helpers/supportNotifier')
const {
  assertValidStatusTransition,
  appendStatusHistory
} = require('../helpers/orderState')
const { recordIntegrationEvent } = require('./erpSync')
const { transformOrder } = require('../graphql/resolvers/merge')
const { publishOrder, publishToUser } = require('../helpers/pubsub')
const { sendNotificationToUser } = require('../helpers/notifications')

const QUEUE_NAME = 'SUPPORT_WATCHERS_QUEUE'
const JOB_TYPE = {
  ORDER_WATCHERS: 'ORDER_WATCHERS',
  STRIPE_ORPHANS: 'STRIPE_ORPHANS'
}

let supportWatchersQueue = null

const resolveCustomerPhone = async(order, UserModel) => {
  if (order.customerPhone) return order.customerPhone
  if (!order.user || !UserModel) return null
  const user = await UserModel.findById(order.user)
  return user?.phone || null
}

const sweepPendingRestaurantTimeouts = async({
  now = new Date(),
  warnMin = config.RESTAURANT_TIMEOUT_WARN_MIN,
  cancelMin = config.RESTAURANT_TIMEOUT_CANCEL_MIN,
  OrderModel = Order,
  UserModel = User,
  notify = emitSupportAlert,
  recordEvent = recordIntegrationEvent,
  transformOrderFn = transformOrder,
  publishOrderFn = publishOrder,
  publishToUserFn = publishToUser,
  sendNotificationToUserFn = sendNotificationToUser
} = {}) => {
  const warnCutoff = new Date(now.getTime() - warnMin * 60 * 1000)
  const cancelCutoff = new Date(now.getTime() - cancelMin * 60 * 1000)
  const pendingOrders = await OrderModel.find({
    orderStatus: 'PENDING',
    createdAt: { $lte: warnCutoff }
  })

  let warned = 0
  let cancelled = 0

  for (const order of pendingOrders) {
    const createdAt = order.createdAt ? new Date(order.createdAt) : null
    if (createdAt && createdAt <= cancelCutoff) {
      assertValidStatusTransition(order.orderStatus, 'CANCELLED', {
        isPickedUp: order.isPickedUp
      })
      order.orderStatus = 'CANCELLED'
      order.cancelledAt = now
      order.reason = 'Restaurant did not respond in time'
      appendStatusHistory(order, {
        status: 'CANCELLED',
        actorType: 'SYSTEM',
        actorId: 'watcher:restaurant-timeout',
        reason: order.reason
      })
      await order.save()

      if (order.paymentStatus === 'PAID') {
        await recordEvent({
          idempotencyKey: `order_cancelled_paid:${String(order._id)}`,
          eventType: 'ORDER_CANCELLED_PAID',
          entityType: 'Order',
          entityId: String(order._id),
          orderId: order.orderId,
          payload: {
            orderId: order.orderId,
            paymentMethod: order.paymentMethod,
            orderAmount: order.orderAmount,
            paidAmount: order.paidAmount || order.orderAmount,
            reason: order.reason,
            cancelledAt: now
          }
        })
      }

      const transformed = transformOrderFn ? await transformOrderFn(order) : order
      publishOrderFn(transformed)
      if (order.user) {
        publishToUserFn(order.user.toString(), transformed, 'update')
        sendNotificationToUserFn(order.user, transformed)
      }

      const customerPhone = await resolveCustomerPhone(order, UserModel)
      await notify({
        type: 'RESTAURANT_TIMEOUT_CANCELLED',
        orderId: order.orderId,
        orderMongoId: order._id,
        customerPhone,
        restaurantId: order.restaurant,
        payload: {
          reason: order.reason,
          paymentStatus: order.paymentStatus,
          refundRequired: order.paymentStatus === 'PAID'
        }
      })
      cancelled++
    } else if (!order.supportAlerts?.pendingWarnedAt) {
      order.supportAlerts = {
        ...(order.supportAlerts || {}),
        pendingWarnedAt: now
      }
      order.isRinged = true
      await order.save()

      const customerPhone = await resolveCustomerPhone(order, UserModel)
      await notify({
        type: 'RESTAURANT_TIMEOUT_WARNING',
        orderId: order.orderId,
        orderMongoId: order._id,
        customerPhone,
        restaurantId: order.restaurant,
        payload: {
          warnMin,
          createdAt
        }
      })
      warned++
    }
  }

  return { warned, cancelled }
}

const sweepUnassignedOrders = async({
  now = new Date(),
  noRiderMin = config.NO_RIDER_ALERT_MIN,
  OrderModel = Order,
  UserModel = User,
  notify = emitSupportAlert
} = {}) => {
  const cutoff = new Date(now.getTime() - noRiderMin * 60 * 1000)
  const orders = await OrderModel.find({
    orderStatus: 'ACCEPTED',
    isPickedUp: { $ne: true },
    rider: null,
    'supportAlerts.noRiderAlertedAt': null,
    $or: [{ isReadyToPickUp: true }, { acceptedAt: { $lte: cutoff } }]
  })

  let alerted = 0
  for (const order of orders) {
    if (order.supportAlerts?.noRiderAlertedAt) continue
    order.supportAlerts = {
      ...(order.supportAlerts || {}),
      noRiderAlertedAt: now
    }
    await order.save()

    const customerPhone = await resolveCustomerPhone(order, UserModel)
    await notify({
      type: 'NO_RIDER_AVAILABLE',
      orderId: order.orderId,
      orderMongoId: order._id,
      customerPhone,
      restaurantId: order.restaurant,
      payload: {
        isReadyToPickUp: Boolean(order.isReadyToPickUp),
        acceptedAt: order.acceptedAt || null
      }
    })
    alerted++
  }

  return { alerted }
}

const sweepLateDeliveries = async({
  now = new Date(),
  graceMin = config.LATE_DELIVERY_GRACE_MIN,
  OrderModel = Order,
  UserModel = User,
  notify = emitSupportAlert
} = {}) => {
  const cutoff = new Date(now.getTime() - graceMin * 60 * 1000)
  const orders = await OrderModel.find({
    orderStatus: { $in: ['ACCEPTED', 'ASSIGNED', 'PICKED'] },
    completionTime: { $lte: cutoff },
    'supportAlerts.lateAlertedAt': null
  })

  let alerted = 0
  for (const order of orders) {
    if (order.supportAlerts?.lateAlertedAt) continue
    order.supportAlerts = {
      ...(order.supportAlerts || {}),
      lateAlertedAt: now
    }
    await order.save()

    const minutesLate = Math.max(
      0,
      Math.round((now.getTime() - new Date(order.completionTime).getTime()) / 60000)
    )
    const customerPhone = await resolveCustomerPhone(order, UserModel)
    await notify({
      type: 'ORDER_DELAYED',
      orderId: order.orderId,
      orderMongoId: order._id,
      customerPhone,
      restaurantId: order.restaurant,
      riderId: order.rider || null,
      payload: {
        completionTime: order.completionTime,
        minutesLate,
        orderStatus: order.orderStatus,
        riderId: order.rider ? String(order.rider) : null
      }
    })
    alerted++
  }

  return { alerted }
}

const sweepStripeOrphans = async({
  now = new Date(),
  minAgeMin = config.STRIPE_ORPHAN_MIN,
  StripeRepo = StripeModel,
  OrderModel = Order,
  retrieveSession = null,
  recoverOrder = null,
  notify = emitSupportAlert
} = {}) => {
  const maxCreatedAt = new Date(now.getTime() - minAgeMin * 60 * 1000)
  const minCreatedAt = new Date(now.getTime() - 24 * 60 * 60 * 1000)

  const candidates = await StripeRepo.find({
    stripeSessionId: { $ne: null },
    createdAt: { $lte: maxCreatedAt, $gte: minCreatedAt }
  })

  let sessionFetcher = retrieveSession
  let orderRecoverer = recoverOrder
  if (!sessionFetcher || !orderRecoverer) {
    const stripeRoutes = require('../routes/stripe')
    if (!sessionFetcher) {
      await stripeRoutes.initializeStripe()
      const stripeInstance = stripeRoutes.getStripe()
      sessionFetcher = id => stripeInstance.checkout.sessions.retrieve(id)
    }
    if (!orderRecoverer) {
      orderRecoverer = stripeRoutes.handleCompletedCheckoutSession
    }
  }

  let checked = 0
  let recovered = 0

  for (const stripeOrder of candidates) {
    checked++
    const existing = await OrderModel.findOne({ orderId: stripeOrder.orderId })
    if (existing) continue

    const session = await sessionFetcher(stripeOrder.stripeSessionId)
    if (session && session.payment_status === 'paid') {
      const createdOrder = await orderRecoverer(
        stripeOrder.stripeSessionId,
        stripeOrder.orderId
      )
      await notify({
        type: 'STRIPE_ORPHAN_RECOVERED',
        orderId: stripeOrder.orderId,
        orderMongoId: createdOrder?._id || null,
        restaurantId: stripeOrder.restaurant,
        payload: {
          stripeSessionId: stripeOrder.stripeSessionId,
          orderAmount: stripeOrder.orderAmount
        }
      })
      recovered++
    }
  }

  return { checked, recovered }
}

const runAllSupportSweeps = async({ includeStripe = false, ...opts } = {}) => {
  const restaurantTimeouts = await sweepPendingRestaurantTimeouts(opts)
  const unassignedOrders = await sweepUnassignedOrders(opts)
  const lateDeliveries = await sweepLateDeliveries(opts)
  let stripeOrphans = { checked: 0, recovered: 0, skipped: !includeStripe }

  if (includeStripe) {
    stripeOrphans = await sweepStripeOrphans(opts)
  }

  return {
    restaurantTimeouts,
    unassignedOrders,
    lateDeliveries,
    stripeOrphans
  }
}

const startSupportWatchers = () => {
  if (!config.SUPPORT_WATCHERS_ENABLED) {
    return null
  }
  if (!supportWatchersQueue) {
    supportWatchersQueue = new Queue(QUEUE_NAME, {
      redis: {
        host: config.REDIS_HOST,
        password: config.REDIS_PASSWORD,
        port: config.REDIS_PORT
      }
    })

    supportWatchersQueue.process(JOB_TYPE.ORDER_WATCHERS, async() => {
      return runAllSupportSweeps({ includeStripe: false })
    })
    supportWatchersQueue.process(JOB_TYPE.STRIPE_ORPHANS, async() => {
      return sweepStripeOrphans()
    })

    supportWatchersQueue.add(
      JOB_TYPE.ORDER_WATCHERS,
      {},
      { repeat: { every: 60000 }, jobId: 'support:order-watchers' }
    )
    supportWatchersQueue.add(
      JOB_TYPE.STRIPE_ORPHANS,
      {},
      { repeat: { every: 300000 }, jobId: 'support:stripe-orphans' }
    )
  }
  return supportWatchersQueue
}

module.exports = {
  QUEUE_NAME,
  JOB_TYPE,
  sweepPendingRestaurantTimeouts,
  sweepUnassignedOrders,
  sweepLateDeliveries,
  sweepStripeOrphans,
  runAllSupportSweeps,
  startSupportWatchers
}
