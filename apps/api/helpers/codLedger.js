const crypto = require('crypto')

const round2 = n => +Number(n || 0).toFixed(2)

const recordCodCollection = async({
  order,
  CodLedgerModel = require('../models/codLedger'),
  RiderModel = require('../models/rider')
}) => {
  if (
    !order ||
    order.paymentMethod !== 'COD' ||
    !order.rider ||
    !(Number(order.orderAmount) > 0)
  ) {
    return { recorded: false, skipped: true, entry: null }
  }

  const entityId = String(order._id || order.id || order.orderId)
  const idempotencyKey = `cod_collect:${entityId}`
  const amount = round2(order.orderAmount)

  let entry = null
  try {
    entry = await CodLedgerModel.create({
      idempotencyKey,
      rider: order.rider,
      order: order._id || null,
      orderId: order.orderId || null,
      entryType: 'COLLECTED',
      amount,
      currency: order.currency || 'EGP',
      reference: order.orderId || entityId,
      note: `COD collected for order ${order.orderId || entityId}`,
      recordedBy: {
        actorType: 'SYSTEM',
        actorId: null
      },
      settledAt: order.deliveredAt || new Date()
    })
  } catch (err) {
    if (err && err.code === 11000) {
      return {
        recorded: false,
        skipped: false,
        alreadyRecorded: true,
        entry: null
      }
    }
    throw err
  }

  await RiderModel.findOneAndUpdate(
    { _id: order.rider },
    { $inc: { codCashInHand: amount } }
  )

  return { recorded: true, skipped: false, alreadyRecorded: false, entry }
}

const recordCodHandover = async({
  riderId,
  amount,
  reference = null,
  note = null,
  actor = {},
  allowOverpay = false,
  CodLedgerModel = require('../models/codLedger'),
  RiderModel = require('../models/rider'),
  recordEvent = null
}) => {
  const handAmount = round2(amount)
  if (!riderId) {
    throw new Error('riderId is required')
  }
  if (!Number.isFinite(handAmount) || handAmount <= 0) {
    throw new Error('Handover amount must be greater than zero')
  }

  const rider = await RiderModel.findById(riderId)
  if (!rider) {
    const err = new Error('Rider not found')
    err.statusCode = 404
    throw err
  }

  const currentCash = round2(rider.codCashInHand || 0)
  if (!allowOverpay && handAmount > currentCash + 0.01) {
    const err = new Error(
      `Handover amount (${handAmount}) exceeds rider COD cash in hand (${currentCash})`
    )
    err.statusCode = 409
    throw err
  }

  const cleanRef = reference ? String(reference).trim() : null
  const suffix = cleanRef || `${Date.now()}:${crypto.randomBytes(6).toString('hex')}`
  const idempotencyKey = `cod_handover:${String(riderId)}:${suffix}`

  let entry = null
  try {
    entry = await CodLedgerModel.create({
      idempotencyKey,
      rider: rider._id || riderId,
      order: null,
      orderId: null,
      entryType: 'HANDOVER',
      amount: -handAmount,
      currency: 'EGP',
      reference: cleanRef,
      note: note || 'COD cash handover to finance',
      recordedBy: {
        actorType: actor.actorType || 'ADMIN',
        actorId: actor.actorId ? String(actor.actorId) : null
      },
      settledAt: new Date()
    })
  } catch (err) {
    if (err && err.code === 11000) {
      return {
        alreadyRecorded: true,
        entry: null,
        rider
      }
    }
    throw err
  }

  const updatedRider = await RiderModel.findOneAndUpdate(
    { _id: riderId },
    { $inc: { codCashInHand: -handAmount } },
    { new: true }
  )

  try {
    const emitEvent =
      recordEvent || require('../queue/erpSync').recordIntegrationEvent
    const entryId = String(entry?._id || idempotencyKey)
    await emitEvent({
      idempotencyKey: `cod_handover:${entryId}`,
      eventType: 'COD_HANDOVER',
      entityType: 'CodLedger',
      entityId: entryId,
      orderId: null,
      payload: {
        riderId: String(riderId),
        riderName: rider.name || null,
        amount: handAmount,
        currency: 'EGP',
        reference: cleanRef,
        note: note || null,
        settledAt: entry?.settledAt || new Date()
      }
    })
  } catch (err) {
    console.error('[codLedger] Failed to record COD_HANDOVER event:', err)
  }

  return {
    alreadyRecorded: false,
    entry,
    rider: updatedRider || { ...rider, codCashInHand: round2(currentCash - handAmount) }
  }
}

const loadEntriesList = async(CodLedgerModel, riderId, limit) => {
  const cursor = CodLedgerModel.find({ rider: riderId })
  if (
    cursor &&
    !Array.isArray(cursor) &&
    typeof cursor.sort === 'function'
  ) {
    return await cursor.sort({ createdAt: -1 }).limit(limit)
  }
  const resolved = await cursor
  return Array.isArray(resolved) ? resolved.slice(0, limit) : []
}

const getRiderCodSummary = async({
  riderId,
  limit = 25,
  CodLedgerModel = require('../models/codLedger'),
  RiderModel = require('../models/rider')
}) => {
  const rider = await RiderModel.findById(riderId)
  if (!rider) {
    const err = new Error('Rider not found')
    err.statusCode = 404
    throw err
  }

  const entries = await loadEntriesList(CodLedgerModel, riderId, limit)
  let totalCollected = 0
  let totalHandedOver = 0
  let totalAdjustments = 0

  for (const e of entries) {
    const amt = Number(e.amount || 0)
    if (e.entryType === 'COLLECTED') {
      totalCollected += amt
    } else if (e.entryType === 'HANDOVER') {
      totalHandedOver += Math.abs(amt)
    } else if (e.entryType === 'ADJUSTMENT') {
      totalAdjustments += amt
    }
  }

  const codCashInHand = round2(rider.codCashInHand || 0)
  const codCashLimit = round2(
    rider.codCashLimit !== undefined && rider.codCashLimit !== null
      ? rider.codCashLimit
      : 5000
  )

  return {
    rider: {
      _id: String(rider._id || riderId),
      name: rider.name,
      phone: rider.phone,
      codCashInHand,
      codCashLimit,
      overLimit: codCashInHand >= codCashLimit
    },
    totals: {
      totalCollected: round2(totalCollected),
      totalHandedOver: round2(totalHandedOver),
      totalAdjustments: round2(totalAdjustments),
      ledgerBalance: round2(totalCollected - totalHandedOver + totalAdjustments)
    },
    entries
  }
}

module.exports = {
  recordCodCollection,
  recordCodHandover,
  getRiderCodSummary
}
