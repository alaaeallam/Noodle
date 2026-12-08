const config = require('../config')
const Order = require('../models/order')
const Restaurant = require('../models/restaurant')
const IntegrationEvent = require('../models/integrationEvent')
const ReconciliationReport = require('../models/reconciliationReport')
const { roundMoney, computeDeliveredEarnings } = require('./orderPricing')
const { createErpClient } = require('./erpClient')
const { emitSupportAlert } = require('./supportNotifier')
const { recordIntegrationEvent } = require('../queue/erpSync')

const getYesterdayDateStr = (now = new Date()) => {
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000)
  return yesterday.toISOString().slice(0, 10)
}

const getDateWindow = dateStr => {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new Error('Invalid date format; expected YYYY-MM-DD')
  }
  const start = new Date(`${dateStr}T00:00:00.000Z`)
  if (
    Number.isNaN(start.getTime()) ||
    start.toISOString().slice(0, 10) !== dateStr
  ) {
    throw new Error(`Invalid calendar date: ${dateStr}`)
  }
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000)
  return { start, end }
}

const fetchDeliveredOrdersForWindow = async({ OrderModel, start, end }) => {
  return OrderModel.find({
    orderStatus: 'DELIVERED',
    $or: [
      { deliveredAt: { $gte: start, $lt: end } },
      { deliveredAt: null, updatedAt: { $gte: start, $lt: end } }
    ]
  })
}

const backfillMissingDeliveredEvents = async({
  dateStr,
  OrderModel = Order,
  RestaurantModel = Restaurant,
  recordEvent = recordIntegrationEvent
} = {}) => {
  const targetDate = dateStr || getYesterdayDateStr()
  const { start, end } = getDateWindow(targetDate)
  const orders = await fetchDeliveredOrdersForWindow({ OrderModel, start, end })

  const restIds = Array.from(
    new Set(
      orders.map(o => (o.restaurant ? String(o.restaurant) : null)).filter(Boolean)
    )
  )
  const restaurants =
    restIds.length > 0 ? await RestaurantModel.find({ _id: { $in: restIds } }) : []
  const restaurantMap = new Map(restaurants.map(r => [String(r._id), r]))

  let backfilled = 0
  for (const order of orders) {
    const entityId = String(order._id || order.id || order.orderId)
    const restaurant = order.restaurant
      ? restaurantMap.get(String(order.restaurant)) || null
      : null
    const earningData = computeDeliveredEarnings({ order, restaurant })
    const res = await recordEvent({
      idempotencyKey: `order_delivered:${entityId}`,
      eventType: 'ORDER_DELIVERED',
      entityType: 'Order',
      entityId,
      orderId: order.orderId,
      payload: {
        orderId: order.orderId,
        paymentMethod: order.paymentMethod,
        orderAmount: order.orderAmount,
        currency: order.currency || config.ERPNEXT_CURRENCY || 'EGP',
        restaurantId: order.restaurant ? String(order.restaurant) : null,
        restaurantName: restaurant?.name || null,
        deliveredAt: order.deliveredAt || order.updatedAt || new Date(),
        ...earningData
      }
    })
    if (res.created) backfilled++
  }

  return {
    date: targetDate,
    scanned: orders.length,
    backfilled
  }
}

const reconcileDate = async({
  dateStr,
  OrderModel = Order,
  IntegrationEventModel = IntegrationEvent,
  ReconciliationReportModel = ReconciliationReport,
  erpClient,
  notify = emitSupportAlert
} = {}) => {
  const targetDate = dateStr || getYesterdayDateStr()
  const { start, end } = getDateWindow(targetDate)

  const orders = await fetchDeliveredOrdersForWindow({ OrderModel, start, end })
  const byPaymentMethod = {}
  let totalAmount = 0

  for (const order of orders) {
    const method = order.paymentMethod || 'COD'
    if (!byPaymentMethod[method]) {
      byPaymentMethod[method] = { count: 0, total: 0 }
    }
    const amt = roundMoney(order.orderAmount || 0)
    byPaymentMethod[method].count += 1
    byPaymentMethod[method].total = roundMoney(byPaymentMethod[method].total + amt)
    totalAmount = roundMoney(totalAmount + amt)
  }

  const expectedKeys = orders.map(
    o => `order_delivered:${String(o._id || o.id || o.orderId)}`
  )
  const events =
    expectedKeys.length > 0
      ? await IntegrationEventModel.find({
        idempotencyKey: { $in: expectedKeys }
      })
      : []

  const eventMap = new Map(events.map(e => [e.idempotencyKey, e]))
  let pendingEventCount = 0
  let failedEventCount = 0
  let deadLetterCount = 0
  const discrepancies = []

  for (const order of orders) {
    const key = `order_delivered:${String(order._id || order.id || order.orderId)}`
    const evt = eventMap.get(key)
    const amt = roundMoney(order.orderAmount || 0)

    if (!evt) {
      discrepancies.push({
        code: 'MISSING_OUTBOX_EVENT',
        orderId: order.orderId,
        noodleAmount: amt,
        erpAmount: 0,
        message: `Delivered order ${order.orderId} has no IntegrationEvent outbox record`
      })
      continue
    }

    if (evt.status === 'PENDING' || evt.status === 'PROCESSING') {
      pendingEventCount++
    } else if (evt.status === 'FAILED') {
      failedEventCount++
    } else if (evt.status === 'DEAD_LETTER') {
      deadLetterCount++
    }

    if (evt.status !== 'SYNCED') {
      discrepancies.push({
        code: 'UNSYNCED_EVENT',
        orderId: order.orderId,
        noodleAmount: amt,
        erpAmount: 0,
        message: `Outbox event ${key} is ${evt.status}`
      })
    }
  }

  const activeErpClient =
    erpClient !== undefined
      ? erpClient
      : config.ERPNEXT_SYNC_ENABLED && config.ERPNEXT_URL
        ? createErpClient()
        : null

  const erpSummary = {
    checkedLive: Boolean(activeErpClient),
    journalEntryCount: 0,
    totalDebits: 0
  }

  if (activeErpClient) {
    const jes = await activeErpClient.listJournalEntriesByDate(targetDate)
    erpSummary.journalEntryCount = jes.length
    erpSummary.totalDebits = roundMoney(
      jes.reduce((sum, je) => sum + Number(je.total_debit || 0), 0)
    )
    const jeByRef = new Map(jes.map(je => [je.custom_noodle_ref, je]))

    for (const order of orders) {
      const key = `order_delivered:${String(order._id || order.id || order.orderId)}`
      const amt = roundMoney(order.orderAmount || 0)
      const je = jeByRef.get(key)
      if (!je) {
        discrepancies.push({
          code: 'MISSING_IN_ERPNEXT',
          orderId: order.orderId,
          noodleAmount: amt,
          erpAmount: 0,
          message: `Order ${order.orderId} (${key}) missing in ERPNext Journal Entries`
        })
      } else {
        const erpAmt = roundMoney(je.total_debit || 0)
        if (Math.abs(amt - erpAmt) > 0.01) {
          discrepancies.push({
            code: 'AMOUNT_MISMATCH',
            orderId: order.orderId,
            noodleAmount: amt,
            erpAmount: erpAmt,
            message: `Order ${order.orderId} mismatch: Noodle=${amt}, ERPNext=${erpAmt}`
          })
        }
      }
    }
  }

  const reportDoc = {
    date: targetDate,
    status: discrepancies.length === 0 ? 'MATCHED' : 'MISMATCH',
    noodleSummary: {
      deliveredCount: orders.length,
      totalAmount,
      byPaymentMethod,
      pendingEventCount,
      failedEventCount,
      deadLetterCount
    },
    erpSummary,
    discrepancies,
    ranAt: new Date()
  }

  const saved = await ReconciliationReportModel.findOneAndUpdate(
    { date: targetDate },
    { $set: reportDoc },
    { upsert: true, new: true }
  )

  if (discrepancies.length > 0 && notify) {
    await notify({
      type: 'ERP_RECONCILIATION_MISMATCH',
      payload: {
        date: targetDate,
        discrepancyCount: discrepancies.length,
        discrepancies: discrepancies.slice(0, 10)
      }
    })
  }

  return saved || reportDoc
}

module.exports = {
  getYesterdayDateStr,
  getDateWindow,
  backfillMissingDeliveredEvents,
  reconcileDate
}
