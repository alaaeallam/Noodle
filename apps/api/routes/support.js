const crypto = require('crypto')
const express = require('express')
const mongoose = require('mongoose')
const config = require('../config')
const Order = require('../models/order')
const User = require('../models/user')
const Restaurant = require('../models/restaurant')
const Rider = require('../models/rider')
const Coupon = require('../models/coupon')
const IntegrationEvent = require('../models/integrationEvent')
const ReconciliationReport = require('../models/reconciliationReport')
const CodLedger = require('../models/codLedger')
const { isSupportAuth, normalizePhoneVariants } = require('../middleware/is-support-auth')
const {
  TERMINAL_STATUSES,
  assertValidStatusTransition,
  appendStatusHistory
} = require('../helpers/orderState')
const { recordAuditLog } = require('../helpers/auditLog')
const { transformOrder } = require('../graphql/resolvers/merge')
const { publishOrder, publishToUser } = require('../helpers/pubsub')
const {
  sendNotificationToUser,
  sendNotificationToRider
} = require('../helpers/notifications')
const {
  sendNotificationToCustomerWeb
} = require('../helpers/firebase-web-notifications')
const {
  MAX_ATTEMPTS,
  JOB_TYPE,
  getErpSyncQueue,
  recordIntegrationEvent
} = require('../queue/erpSync')
const { runAllSupportSweeps } = require('../queue/supportWatchers')
const { createErpClient } = require('../helpers/erpClient')
const {
  checkCustomFields,
  verifyRequiredAccounts
} = require('../helpers/erpProvisioner')
const {
  getDateWindow,
  backfillMissingDeliveredEvents,
  reconcileDate
} = require('../helpers/erpReconciliation')
const { createPaymobClient } = require('../helpers/paymobClient')
const {
  recordCodHandover,
  getRiderCodSummary
} = require('../helpers/codLedger')
const {
  buildEtaReceiptPayload,
  validateEtaReceiptPayload
} = require('../helpers/etaReceipt')

const router = express.Router()

const STATUS_LABELS = {
  PENDING: {
    en: 'Waiting for restaurant confirmation',
    ar: 'المطعم استلم الطلب وبانتظار التأكيد'
  },
  ACCEPTED: {
    en: 'Being prepared at the restaurant',
    ar: 'المطعم بيجهز طلبك دلوقتي'
  },
  ASSIGNED: {
    en: 'Rider assigned and heading to restaurant',
    ar: 'تم تعيين المندوب وفي طريقه للمطعم'
  },
  PICKED: {
    en: 'Out for delivery',
    ar: 'الطلب في الطريق إليك'
  },
  DELIVERED: {
    en: 'Delivered',
    ar: 'تم توصيل الطلب'
  },
  COMPLETED: {
    en: 'Completed',
    ar: 'تم إتمام الطلب'
  },
  CANCELLED: {
    en: 'Cancelled',
    ar: 'تم إلغاء الطلب'
  }
}

const escapeRegex = str => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const formatSupportOrder = (
  order,
  { restaurant = null, rider = null, includePrivate = true } = {}
) => {
  const status = order.orderStatus || 'PENDING'
  const labels = STATUS_LABELS[status] || { en: status, ar: status }
  const isLate =
    !TERMINAL_STATUSES.has(status) &&
    Boolean(
      order.completionTime && Date.now() > new Date(order.completionTime).getTime()
    )
  const webBase = (config.WEB_URL || '').replace(/\/+$/, '')
  const trackingUrl = webBase
    ? `${webBase}/order/${order._id}/tracking`
    : `/order/${order._id}/tracking`

  const base = {
    _id: String(order._id),
    orderId: order.orderId,
    orderSource: order.orderSource || 'CUSTOMER',
    orderStatus: status,
    statusLabelEn: labels.en,
    statusLabelAr: labels.ar,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    orderAmount: order.orderAmount,
    currency: order.currency || config.ERPNEXT_CURRENCY || 'EGP',
    isPickedUp: Boolean(order.isPickedUp),
    isReadyToPickUp: Boolean(order.isReadyToPickUp),
    isLate,
    orderDate: order.orderDate,
    completionTime: order.completionTime,
    preparationTime: order.preparationTime,
    acceptedAt: order.acceptedAt,
    assignedAt: order.assignedAt,
    pickedAt: order.pickedAt,
    deliveredAt: order.deliveredAt,
    cancelledAt: order.cancelledAt,
    reason: order.reason || null,
    trackingUrl,
    restaurant: restaurant
      ? {
        _id: String(restaurant._id),
        name: restaurant.name,
        phone: restaurant.phone || null
      }
      : order.restaurant
        ? { _id: String(order.restaurant), name: null, phone: null }
        : null,
    rider: rider
      ? {
        _id: String(rider._id),
        name: rider.name || rider.username || null,
        ...(includePrivate ? { phone: rider.phone || null } : {})
      }
      : null,
    redacted: !includePrivate
  }

  if (includePrivate) {
    base.customerName = order.customerName || null
    base.customerPhone = order.customerPhone || null
    base.deliveryAddress = order.deliveryAddress || null
    base.items = order.items || []
    if (order.proofOfDelivery) {
      base.proofOfDelivery = {
        otpRequired: Boolean(order.proofOfDelivery.otpRequired),
        otpCode: order.proofOfDelivery.otpCode || null,
        verifiedAt: order.proofOfDelivery.verifiedAt || null,
        photoUrl: order.proofOfDelivery.photoUrl || null
      }
    }
  }

  return base
}

const loadRelatedEntities = async orders => {
  const restIds = Array.from(
    new Set(orders.map(o => (o.restaurant ? String(o.restaurant) : null)).filter(Boolean))
  )
  const riderIds = Array.from(
    new Set(orders.map(o => (o.rider ? String(o.rider) : null)).filter(Boolean))
  )

  const [restaurants, riders] = await Promise.all([
    restIds.length > 0 ? Restaurant.find({ _id: { $in: restIds } }) : [],
    riderIds.length > 0 ? Rider.find({ _id: { $in: riderIds } }) : []
  ])

  const restaurantMap = new Map(restaurants.map(r => [String(r._id), r]))
  const riderMap = new Map(riders.map(r => [String(r._id), r]))
  return { restaurantMap, riderMap }
}

const findOrderByIdOrOrderId = async idOrOrderId => {
  if (mongoose.Types.ObjectId.isValid(idOrOrderId)) {
    const byId = await Order.findById(idOrOrderId)
    if (byId) return byId
  }
  return Order.findOne({ orderId: idOrOrderId })
}

const handleGetCustomerByPhone = async(req, res) => {
  try {
    const rawPhone = req.query?.phone
    const variants = normalizePhoneVariants(rawPhone)
    if (variants.length === 0) {
      return res.status(400).json({ error: 'Query parameter "phone" is required' })
    }

    const user = await User.findOne(
      { phone: { $in: variants } },
      '-password -notificationToken -notificationTokenWeb'
    )

    const activeStatuses = ['PENDING', 'ACCEPTED', 'ASSIGNED', 'PICKED']
    const orderFilter = user
      ? {
        $or: [{ user: user._id }, { customerPhone: { $in: variants } }]
      }
      : { customerPhone: { $in: variants } }

    const activeOrders = await Order.find({
      ...orderFilter,
      orderStatus: { $in: activeStatuses }
    })
      .sort({ createdAt: -1 })
      .limit(10)

    const recentOrders = await Order.find(orderFilter)
      .sort({ createdAt: -1 })
      .limit(5)

    const allOrders = [...activeOrders, ...recentOrders]
    const { restaurantMap, riderMap } = await loadRelatedEntities(allOrders)

    const mapOrder = o =>
      formatSupportOrder(o, {
        restaurant: o.restaurant ? restaurantMap.get(String(o.restaurant)) : null,
        rider: o.rider ? riderMap.get(String(o.rider)) : null,
        includePrivate: true
      })

    const found = Boolean(user || allOrders.length > 0)
    return res.json({
      found,
      customer: user
        ? {
          _id: String(user._id),
          name: user.name,
          email: user.email,
          phone: user.phone
        }
        : null,
      activeOrders: activeOrders.map(mapOrder),
      recentOrders: recentOrders.map(mapOrder)
    })
  } catch (err) {
    console.error('[support] getCustomerByPhone error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}

const handleGetOrderByNumber = async(req, res) => {
  try {
    const rawOrderId = req.params?.orderId
    if (!rawOrderId) {
      return res.status(400).json({ error: 'orderId is required' })
    }
    const order = await Order.findOne({
      orderId: new RegExp(`^${escapeRegex(rawOrderId)}$`, 'i')
    })
    if (!order) {
      return res.status(404).json({ error: 'Order not found' })
    }

    const [restaurant, rider, user] = await Promise.all([
      order.restaurant ? Restaurant.findById(order.restaurant) : null,
      order.rider ? Rider.findById(order.rider) : null,
      order.user ? User.findById(order.user) : null
    ])

    const queryPhone = req.query?.phone
    let ownershipVerified = false
    if (queryPhone) {
      const providedVariants = normalizePhoneVariants(String(queryPhone))
      const ownerPhones = new Set([
        ...normalizePhoneVariants(user?.phone),
        ...normalizePhoneVariants(order.customerPhone)
      ])
      ownershipVerified = providedVariants.some(v => ownerPhones.has(v))
    }

    const isBot = req.supportActor?.actorType === 'SUPPORT_BOT'
    const includePrivate = !isBot || ownershipVerified

    return res.json({
      ownershipVerified,
      order: formatSupportOrder(order, {
        restaurant,
        rider,
        includePrivate
      })
    })
  } catch (err) {
    console.error('[support] getOrderByNumber error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}

const handleGetOrderTimeline = async(req, res) => {
  try {
    const order = await findOrderByIdOrOrderId(req.params?.id)
    if (!order) {
      return res.status(404).json({ error: 'Order not found' })
    }

    const [restaurant, rider, erpEvents] = await Promise.all([
      order.restaurant ? Restaurant.findById(order.restaurant) : null,
      order.rider ? Rider.findById(order.rider) : null,
      IntegrationEvent.find({
        entityType: 'Order',
        entityId: String(order._id)
      }).sort({ createdAt: -1 })
    ])

    return res.json({
      order: formatSupportOrder(order, {
        restaurant,
        rider,
        includePrivate: true
      }),
      financials: {
        itemsSubtotal: order.itemsSubtotal || 0,
        discountAmount: order.discountAmount || 0,
        netItemsSubtotal: order.netItemsSubtotal || 0,
        deliveryCharges: order.deliveryCharges || 0,
        taxRate: order.taxRate || 0,
        taxationAmount: order.taxationAmount || 0,
        tipping: order.tipping || 0,
        orderAmount: order.orderAmount || 0,
        currency: order.currency || config.ERPNEXT_CURRENCY || 'EGP'
      },
      statusHistory: order.statusHistory || [],
      erpEvents
    })
  } catch (err) {
    console.error('[support] getOrderTimeline error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}

const handleCancelOrder = async(req, res) => {
  try {
    const order = await findOrderByIdOrOrderId(req.params?.id)
    if (!order) {
      return res.status(404).json({ error: 'Order not found' })
    }

    const { reason, allowAfterAccept = false } = req.body || {}
    if (order.orderStatus !== 'PENDING' && !allowAfterAccept) {
      return res.status(409).json({
        error: 'Order already accepted; human agent approval required',
        requiresHandoff: true,
        orderStatus: order.orderStatus
      })
    }

    const previousStatus = order.orderStatus
    try {
      assertValidStatusTransition(previousStatus, 'CANCELLED', {
        isPickedUp: order.isPickedUp,
        allowAdminSkip: Boolean(allowAfterAccept)
      })
    } catch (transitionErr) {
      return res.status(409).json({ error: transitionErr.message })
    }

    const cancelReason = reason || 'Cancelled by support'
    order.orderStatus = 'CANCELLED'
    order.cancelledAt = new Date()
    order.reason = cancelReason
    appendStatusHistory(order, {
      status: 'CANCELLED',
      actorType: req.supportActor?.actorType || 'SUPPORT_BOT',
      actorId: req.supportActor?.actorId || null,
      reason: cancelReason
    })

    const saved = await order.save()

    const transformed = await transformOrder(saved)
    publishOrder(transformed)

    if (saved.user) {
      publishToUser(saved.user.toString(), transformed, 'update')
      sendNotificationToUser(saved.user, transformed)
      const user = await User.findById(saved.user)
      if (user?.notificationTokenWeb) {
        sendNotificationToCustomerWeb(
          user.notificationTokenWeb,
          `Order status: ${saved.orderStatus}`,
          `Order ID ${saved.orderId}`
        )
      }
    }
    if (saved.rider) {
      sendNotificationToRider(saved.rider.toString(), transformed)
    }

    const refundRequired = saved.paymentStatus === 'PAID'
    if (refundRequired) {
      await recordIntegrationEvent({
        idempotencyKey: `order_cancelled_paid:${String(saved._id)}`,
        eventType: 'ORDER_CANCELLED_PAID',
        entityType: 'Order',
        entityId: String(saved._id),
        orderId: saved.orderId,
        payload: {
          orderId: saved.orderId,
          paymentMethod: saved.paymentMethod,
          orderAmount: saved.orderAmount,
          paidAmount: saved.paidAmount || saved.orderAmount,
          reason: cancelReason,
          cancelledAt: saved.cancelledAt
        }
      })
    }

    await recordAuditLog({
      req,
      action: 'SUPPORT_CANCEL_ORDER',
      targetType: 'Order',
      targetId: saved._id,
      changes: {
        previousStatus,
        newStatus: 'CANCELLED',
        reason: cancelReason,
        allowAfterAccept: Boolean(allowAfterAccept),
        refundRequired
      }
    })

    return res.json({
      cancelled: true,
      refundRequired,
      order: formatSupportOrder(saved, { includePrivate: true })
    })
  } catch (err) {
    console.error('[support] cancelOrder error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}

const handleCreateCompensationCoupon = async(req, res) => {
  try {
    const { discountPercent, reason } = req.body || {}
    const parsedDiscount = Number(discountPercent)
    if (!Number.isFinite(parsedDiscount) || parsedDiscount < 1 || parsedDiscount > 50) {
      return res.status(400).json({
        error: 'discountPercent must be a number between 1 and 50'
      })
    }

    const order = await findOrderByIdOrOrderId(req.params?.id)
    if (!order) {
      return res.status(404).json({ error: 'Order not found' })
    }

    const suffix = crypto.randomBytes(2).toString('hex').toUpperCase()
    const code = `COMP-${order.orderId}-${suffix}`
    const coupon = await Coupon.create({
      title: code,
      discount: parsedDiscount,
      enabled: true,
      isActive: true,
      restaurant: null
    })

    await recordAuditLog({
      req,
      action: 'SUPPORT_CREATE_COMPENSATION_COUPON',
      targetType: 'Coupon',
      targetId: coupon._id,
      changes: {
        orderId: order.orderId,
        code,
        discountPercent: parsedDiscount,
        reason: reason || null
      }
    })

    return res.status(201).json({
      orderId: order.orderId,
      coupon: {
        _id: String(coupon._id),
        title: coupon.title,
        discount: coupon.discount
      }
    })
  } catch (err) {
    console.error('[support] createCompensationCoupon error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}

const handleListErpEvents = async(req, res) => {
  try {
    const filter = {}
    if (req.query?.status) filter.status = String(req.query.status)
    if (req.query?.orderId) filter.orderId = String(req.query.orderId)

    const requestedLimit = Number(req.query?.limit || 25)
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(100, Math.max(1, Math.floor(requestedLimit)))
      : 25

    const [events, statusAgg] = await Promise.all([
      IntegrationEvent.find(filter).sort({ createdAt: -1 }).limit(limit),
      IntegrationEvent.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } }
      ])
    ])

    const counts = statusAgg.reduce((acc, row) => {
      acc[row._id] = row.count
      return acc
    }, {})

    return res.json({ events, counts })
  } catch (err) {
    console.error('[support] listErpEvents error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}

const handleRetryErpEvent = async(req, res) => {
  try {
    const event = await IntegrationEvent.findById(req.params?.id)
    if (!event) {
      return res.status(404).json({ error: 'Integration event not found' })
    }
    if (event.status === 'SYNCED') {
      return res.status(409).json({ error: 'Event is already synced' })
    }

    const previousStatus = event.status
    event.status = 'PENDING'
    event.lastError = null
    await event.save()

    if (config.ERPNEXT_SYNC_ENABLED) {
      const queue = getErpSyncQueue()
      if (queue) {
        await queue.add(
          JOB_TYPE.SYNC_EVENT,
          { idempotencyKey: event.idempotencyKey },
          {
            jobId: `${event.idempotencyKey}:retry:${Date.now()}`,
            attempts: MAX_ATTEMPTS,
            backoff: { type: 'exponential', delay: 30000 },
            removeOnComplete: 100
          }
        )
      }
    }

    await recordAuditLog({
      req,
      action: 'SUPPORT_RETRY_ERP_EVENT',
      targetType: 'IntegrationEvent',
      targetId: event._id,
      changes: {
        idempotencyKey: event.idempotencyKey,
        previousStatus,
        newStatus: 'PENDING'
      }
    })

    return res.json({ retried: true, event })
  } catch (err) {
    console.error('[support] retryErpEvent error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}

const handleRunWatchers = async(req, res) => {
  try {
    const { includeStripe = false } = req.body || {}
    const results = await runAllSupportSweeps({
      includeStripe: Boolean(includeStripe)
    })

    await recordAuditLog({
      req,
      action: 'SUPPORT_RUN_WATCHERS',
      targetType: 'System',
      targetId: 'support-watchers',
      changes: results
    })

    return res.json({ ok: true, results })
  } catch (err) {
    console.error('[support] runWatchers error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}

const handleListReconciliationReports = async(req, res) => {
  try {
    const requestedLimit = Number(req.query?.limit || 14)
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(60, Math.max(1, Math.floor(requestedLimit)))
      : 14
    const reports = await ReconciliationReport.find({})
      .sort({ date: -1 })
      .limit(limit)
    return res.json({ reports })
  } catch (err) {
    console.error('[support] listReconciliationReports error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}

const handleRunReconciliation = async(req, res) => {
  try {
    const { date, backfillMissing = false } = req.body || {}
    if (date !== undefined && date !== null && date !== '') {
      try {
        getDateWindow(String(date))
      } catch (dateErr) {
        return res.status(400).json({ error: dateErr.message })
      }
    }

    const dateStr = date ? String(date) : undefined
    const backfill = backfillMissing
      ? await backfillMissingDeliveredEvents({ dateStr })
      : null
    const report = await reconcileDate({
      dateStr,
      erpClient: config.ERPNEXT_URL ? createErpClient() : null
    })

    await recordAuditLog({
      req,
      action: 'SUPPORT_RUN_RECONCILIATION',
      targetType: 'ReconciliationReport',
      targetId: report.date,
      changes: {
        date: report.date,
        status: report.status,
        backfill,
        discrepancyCount: (report.discrepancies || []).length
      }
    })

    return res.json({ ok: true, backfill, report })
  } catch (err) {
    console.error('[support] runReconciliation error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}

const handleCheckErpSetup = async(req, res) => {
  try {
    if (!config.ERPNEXT_URL) {
      return res.status(503).json({ error: 'ERPNEXT_URL is not configured' })
    }
    const erpClient = createErpClient()
    const [customFields, accounts] = await Promise.all([
      checkCustomFields(erpClient),
      verifyRequiredAccounts(erpClient)
    ])
    const ok = customFields.missing.length === 0 && accounts.ok
    return res.json({ ok, customFields, accounts })
  } catch (err) {
    console.error('[support] checkErpSetup error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}

const handleRefundOrder = async(req, res) => {
  try {
    const order = await findOrderByIdOrOrderId(req.params.id)
    if (!order) {
      return res.status(404).json({ error: 'Order not found' })
    }
    if (order.paymentStatus === 'REFUNDED') {
      return res.status(409).json({ error: 'Order is already refunded' })
    }
    if (order.paymentStatus !== 'PAID') {
      return res.status(400).json({ error: 'Only PAID orders can be refunded' })
    }

    const amount = Number(req.body?.amount || order.orderAmount || 0)
    if (!(amount > 0) || amount > Number(order.orderAmount || 0) + 0.01) {
      return res.status(400).json({ error: 'Invalid refund amount' })
    }

    if (order.paymentMethod === 'PAYMOB') {
      if (!config.PAYMOB_SECRET_KEY) {
        return res.status(503).json({ error: 'PAYMOB_SECRET_KEY is not configured' })
      }
      const txId = order.paymentGateway?.transactionId
      if (!txId) {
        return res.status(400).json({ error: 'Order has no Paymob transactionId' })
      }
      const paymob = createPaymobClient()
      const refundRes = await paymob.refundTransaction({
        transactionId: txId,
        amountCents: Math.round(amount * 100)
      })
      order.paymentGateway = {
        ...(order.paymentGateway || {}),
        provider: 'PAYMOB',
        refundId: refundRes?.id ? String(refundRes.id) : null,
        refundedAt: new Date()
      }
    }

    order.paymentStatus = 'REFUNDED'
    await order.save()

    await recordIntegrationEvent({
      idempotencyKey: `refund_issued:${String(order._id || order.orderId)}`,
      eventType: 'REFUND_ISSUED',
      entityType: 'Order',
      entityId: String(order._id || order.orderId),
      orderId: order.orderId,
      payload: {
        orderId: order.orderId,
        paymentMethod: order.paymentMethod,
        amount,
        currency: order.currency || 'EGP',
        reason: req.body?.reason || 'Support refund'
      }
    })

    await recordAuditLog({
      req,
      actorType: req.supportActor?.actorType || 'ADMIN',
      actorId: req.supportActor?.actorId || null,
      action: 'SUPPORT_REFUND_ORDER',
      targetType: 'Order',
      targetId: String(order._id),
      changes: {
        orderId: order.orderId,
        amount,
        paymentMethod: order.paymentMethod,
        reason: req.body?.reason || 'Support refund'
      }
    })

    return res.json({
      ok: true,
      orderId: order.orderId,
      paymentStatus: order.paymentStatus,
      refundId: order.paymentGateway?.refundId || null
    })
  } catch (err) {
    console.error('[support] refundOrder error:', err)
    return res.status(500).json({ error: err.message || 'Internal server error' })
  }
}

const handleListRiderCodBalances = async(req, res) => {
  try {
    const riders = await Rider.find(
      { isActive: true },
      'name username phone codCashInHand codCashLimit currentWalletAmount'
    ).sort({ codCashInHand: -1 })

    const items = riders.map(r => {
      const cash = +Number(r.codCashInHand || 0).toFixed(2)
      const limit = +Number(
        r.codCashLimit !== undefined && r.codCashLimit !== null
          ? r.codCashLimit
          : 5000
      ).toFixed(2)
      return {
        _id: String(r._id),
        name: r.name,
        username: r.username,
        phone: r.phone || null,
        codCashInHand: cash,
        codCashLimit: limit,
        overLimit: cash >= limit,
        tipWalletBalance: +Number(r.currentWalletAmount || 0).toFixed(2)
      }
    })

    const totalCashInHand = +items
      .reduce((sum, r) => sum + r.codCashInHand, 0)
      .toFixed(2)

    return res.json({ count: items.length, totalCashInHand, riders: items })
  } catch (err) {
    console.error('[support] listRiderCodBalances error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}

const handleGetRiderCodLedger = async(req, res) => {
  try {
    const limit = Math.min(100, Math.max(1, Number(req.query?.limit) || 25))
    const summary = await getRiderCodSummary({
      riderId: req.params.id,
      limit,
      CodLedgerModel: CodLedger,
      RiderModel: Rider
    })
    return res.json(summary)
  } catch (err) {
    if (err.statusCode === 404) {
      return res.status(404).json({ error: err.message })
    }
    console.error('[support] getRiderCodLedger error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}

const handleRecordRiderCodHandover = async(req, res) => {
  try {
    const { amount, reference, note, allowOverpay } = req.body || {}
    const result = await recordCodHandover({
      riderId: req.params.id,
      amount,
      reference,
      note,
      allowOverpay: Boolean(allowOverpay),
      actor: {
        actorType: req.supportActor?.actorType || 'ADMIN',
        actorId: req.supportActor?.actorId || null
      },
      CodLedgerModel: CodLedger,
      RiderModel: Rider
    })

    await recordAuditLog({
      req,
      actorType: req.supportActor?.actorType || 'ADMIN',
      actorId: req.supportActor?.actorId || null,
      action: 'RIDER_COD_HANDOVER',
      targetType: 'Rider',
      targetId: String(req.params.id),
      changes: { amount, reference: reference || null }
    })

    return res.json({
      ok: true,
      alreadyRecorded: result.alreadyRecorded,
      codCashInHand: +Number(result.rider?.codCashInHand || 0).toFixed(2),
      entry: result.entry
    })
  } catch (err) {
    if (err.statusCode === 404 || err.statusCode === 409) {
      return res.status(err.statusCode).json({ error: err.message })
    }
    if (err.message && err.message.includes('Handover amount')) {
      return res.status(400).json({ error: err.message })
    }
    console.error('[support] recordRiderCodHandover error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}

const handleGetOrderEtaReceipt = async(req, res) => {
  try {
    const order = await findOrderByIdOrOrderId(req.params.id)
    if (!order) {
      return res.status(404).json({ error: 'Order not found' })
    }
    const restaurant = order.restaurant
      ? await Restaurant.findById(order.restaurant)
      : null
    const receipt = buildEtaReceiptPayload({ order, restaurant })
    const validation = validateEtaReceiptPayload(receipt)
    return res.json({
      orderId: order.orderId,
      etaEnabled: config.ETA_ENABLED,
      etaStatus: order.etaReceipt || null,
      validation,
      receipt
    })
  } catch (err) {
    console.error('[support] getOrderEtaReceipt error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}

router.use(isSupportAuth)
router.get('/customers/by-phone', handleGetCustomerByPhone)
router.get('/orders/by-number/:orderId', handleGetOrderByNumber)
router.get('/orders/:id/timeline', handleGetOrderTimeline)
router.get('/orders/:id/eta-receipt', handleGetOrderEtaReceipt)
router.post('/orders/:id/cancel', handleCancelOrder)
router.post('/orders/:id/refund', handleRefundOrder)
router.post('/orders/:id/compensation-coupon', handleCreateCompensationCoupon)
router.get('/riders/cod-balances', handleListRiderCodBalances)
router.get('/riders/:id/cod-ledger', handleGetRiderCodLedger)
router.post('/riders/:id/cod-handover', handleRecordRiderCodHandover)
router.get('/erp/events', handleListErpEvents)
router.post('/erp/events/:id/retry', handleRetryErpEvent)
router.get('/erp/reconciliation', handleListReconciliationReports)
router.post('/erp/reconciliation/run', handleRunReconciliation)
router.post('/erp/check-setup', handleCheckErpSetup)
router.post('/watchers/run', handleRunWatchers)

router.handlers = {
  handleGetCustomerByPhone,
  handleGetOrderByNumber,
  handleGetOrderTimeline,
  handleGetOrderEtaReceipt,
  handleCancelOrder,
  handleRefundOrder,
  handleCreateCompensationCoupon,
  handleListRiderCodBalances,
  handleGetRiderCodLedger,
  handleRecordRiderCodHandover,
  handleListErpEvents,
  handleRetryErpEvent,
  handleRunWatchers,
  handleListReconciliationReports,
  handleRunReconciliation,
  handleCheckErpSetup
}
router.formatSupportOrder = formatSupportOrder

module.exports = router
