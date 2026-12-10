const { order_status } = require('./enum')
const { computeDeliveredEarnings } = require('./orderPricing')
const config = require('../config')
const { recordCodCollection } = require('./codLedger')
const { buildEtaReceiptPayload } = require('./etaReceipt')

const TERMINAL_STATUSES = new Set(['DELIVERED', 'CANCELLED', 'COMPLETED'])

const ALLOWED_TRANSITIONS = {
  PENDING: ['ACCEPTED', 'CANCELLED'],
  ACCEPTED: ['ASSIGNED', 'PICKED', 'DELIVERED', 'CANCELLED'],
  ASSIGNED: ['PICKED', 'ACCEPTED', 'CANCELLED'],
  PICKED: ['DELIVERED', 'CANCELLED'],
  DELIVERED: [],
  CANCELLED: [],
  COMPLETED: []
}

const assertValidStatusTransition = (
  currentStatus,
  nextStatus,
  { isPickedUp = false, allowAdminSkip = false } = {}
) => {
  if (!order_status.includes(nextStatus)) {
    throw new Error(`Invalid order status: ${nextStatus}`)
  }
  if (currentStatus === nextStatus) {
    throw new Error(`Order is already ${nextStatus}`)
  }
  if (TERMINAL_STATUSES.has(currentStatus)) {
    throw new Error(
      `Cannot transition order from terminal status ${currentStatus} to ${nextStatus}`
    )
  }
  if (allowAdminSkip) {
    if (nextStatus === 'PENDING') {
      throw new Error(`Cannot transition order back to PENDING from ${currentStatus}`)
    }
    return
  }
  const allowed = ALLOWED_TRANSITIONS[currentStatus] || []
  if (!allowed.includes(nextStatus)) {
    throw new Error(
      `Invalid status transition from ${currentStatus} to ${nextStatus}`
    )
  }
  if (currentStatus === 'ACCEPTED' && nextStatus === 'DELIVERED' && !isPickedUp) {
    throw new Error('Delivery order cannot jump from ACCEPTED to DELIVERED')
  }
}

const appendStatusHistory = (order, { status, actorType, actorId, reason }) => {
  if (!Array.isArray(order.statusHistory)) {
    order.statusHistory = []
  }
  order.statusHistory.push({
    status,
    actorType: actorType || 'SYSTEM',
    actorId: actorId ? String(actorId) : null,
    reason: reason || null,
    at: new Date()
  })
}

const generateNextOrderId = async(RestaurantModel, restaurantId) => {
  const updated = await RestaurantModel.findOneAndUpdate(
    { _id: restaurantId },
    { $inc: { orderId: 1 } },
    { new: true }
  )
  if (!updated) {
    throw new Error('Restaurant not found')
  }
  return `${updated.orderPrefix}-${updated.orderId}`
}

const settleDeliveredOrder = async({
  order,
  EarningModel = require('../models/earnings'),
  RestaurantModel = require('../models/restaurant'),
  RiderModel = require('../models/rider'),
  TransactionModel = require('../models/transaction'),
  CodLedgerModel = null,
  recordEvent = null
}) => {
  const restaurant = order.restaurant
    ? await RestaurantModel.findById(order.restaurant)
    : null
  const earningData = computeDeliveredEarnings({ order, restaurant })

  let earning = null
  try {
    earning = await EarningModel.create(earningData)
  } catch (err) {
    if (err && err.code === 11000) {
      return { alreadySettled: true, earning: null }
    }
    throw err
  }

  if (order.restaurant && earningData.storeEarnings.totalEarnings > 0) {
    await RestaurantModel.findOneAndUpdate(
      { _id: order.restaurant },
      {
        $inc: {
          currentWalletAmount: earningData.storeEarnings.totalEarnings,
          totalWalletAmount: earningData.storeEarnings.totalEarnings
        }
      }
    )
  }

  if (order.rider && earningData.riderEarnings.tip > 0) {
    await RiderModel.findOneAndUpdate(
      { _id: order.rider },
      {
        $inc: {
          currentWalletAmount: earningData.riderEarnings.tip,
          totalWalletAmount: earningData.riderEarnings.tip
        }
      }
    )
    try {
      await TransactionModel.create({
        transactionId: `TXN-${order.orderId}`,
        userType: 'RIDER',
        rider: order.rider,
        amountTransferred: earningData.riderEarnings.tip,
        status: 'PAID'
      })
    } catch (err) {
      if (!err || err.code !== 11000) {
        throw err
      }
    }
  }

  try {
    const mongoose = require('mongoose')
    if (CodLedgerModel || mongoose.connection.readyState === 1) {
      await recordCodCollection({
        order,
        CodLedgerModel: CodLedgerModel || require('../models/codLedger'),
        RiderModel
      })
    }
  } catch (err) {
    console.error('[codLedger] Failed to record COD collection:', err)
  }

  try {
    const emitEvent =
      recordEvent || require('../queue/erpSync').recordIntegrationEvent
    const entityId = String(order._id || order.id || order.orderId)
    await emitEvent({
      idempotencyKey: `order_delivered:${entityId}`,
      eventType: 'ORDER_DELIVERED',
      entityType: 'Order',
      entityId,
      orderId: order.orderId,
      payload: {
        orderId: order.orderId,
        paymentMethod: order.paymentMethod,
        orderAmount: order.orderAmount,
        currency: order.currency || 'EGP',
        restaurantId: order.restaurant ? String(order.restaurant) : null,
        restaurantName: restaurant?.name || null,
        deliveredAt: order.deliveredAt || new Date(),
        ...earningData
      }
    })
    if (config.ETA_ENABLED) {
      const receipt = buildEtaReceiptPayload({ order, restaurant })
      await emitEvent({
        idempotencyKey: `eta_ereceipt:${entityId}`,
        target: 'ETA',
        eventType: 'ETA_ERECEIPT',
        entityType: 'Order',
        entityId,
        orderId: order.orderId,
        payload: receipt
      })
    }
  } catch (err) {
    console.error('[erpSync] Failed to record ORDER_DELIVERED event:', err)
  }

  return { alreadySettled: false, earning }
}

module.exports = {
  TERMINAL_STATUSES,
  ALLOWED_TRANSITIONS,
  assertValidStatusTransition,
  appendStatusHistory,
  generateNextOrderId,
  settleDeliveredOrder
}
