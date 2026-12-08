const Queue = require('bull')
const config = require('../config')
const IntegrationEvent = require('../models/integrationEvent')
const { createErpClient } = require('../helpers/erpClient')

const MAX_ATTEMPTS = 8
const QUEUE_NAME = 'ERP_SYNC_QUEUE'
const JOB_TYPE = {
  SYNC_EVENT: 'SYNC_EVENT',
  NIGHTLY_RECONCILIATION: 'NIGHTLY_RECONCILIATION'
}

let erpSyncQueue = null

const processIntegrationEvent = async(
  idempotencyKey,
  {
    IntegrationEventModel = IntegrationEvent,
    erpClient = createErpClient(),
    maxAttempts = MAX_ATTEMPTS
  } = {}
) => {
  const event = await IntegrationEventModel.findOne({ idempotencyKey })
  if (!event || event.status === 'SYNCED') {
    return { skipped: true, event: event || null }
  }

  event.status = 'PROCESSING'
  event.attempts = (event.attempts || 0) + 1
  await event.save()

  try {
    const res = await erpClient.syncEvent(event)
    event.status = 'SYNCED'
    event.externalDocType = res.externalDocType
    event.externalDocName = res.externalDocName
    event.syncedAt = new Date()
    event.lastError = null
    await event.save()
    return { synced: true, event }
  } catch (err) {
    event.lastError = err?.message || String(err)
    event.status = event.attempts >= maxAttempts ? 'DEAD_LETTER' : 'FAILED'
    await event.save()
    throw err
  }
}

const getErpSyncQueue = () => {
  if (!config.ERPNEXT_SYNC_ENABLED) {
    return null
  }
  if (!erpSyncQueue) {
    erpSyncQueue = new Queue(QUEUE_NAME, {
      redis: {
        host: config.REDIS_HOST,
        password: config.REDIS_PASSWORD,
        port: config.REDIS_PORT
      }
    })
    erpSyncQueue.process(JOB_TYPE.SYNC_EVENT, async job => {
      return processIntegrationEvent(job.data.idempotencyKey)
    })
    erpSyncQueue.process(JOB_TYPE.NIGHTLY_RECONCILIATION, async job => {
      const { reconcileDate } = require('../helpers/erpReconciliation')
      return reconcileDate({ dateStr: job.data?.dateStr })
    })
    erpSyncQueue.add(
      JOB_TYPE.NIGHTLY_RECONCILIATION,
      {},
      { repeat: { cron: '0 2 * * *' }, jobId: 'erp:nightly-reconciliation' }
    )
  }
  return erpSyncQueue
}

const recordIntegrationEvent = async({
  idempotencyKey,
  target = 'ERPNEXT',
  eventType,
  entityType,
  entityId,
  orderId = null,
  payload,
  IntegrationEventModel = IntegrationEvent,
  enqueueFn = null
}) => {
  let event = null
  try {
    event = await IntegrationEventModel.create({
      idempotencyKey,
      target,
      eventType,
      entityType,
      entityId,
      orderId,
      payload,
      status: 'PENDING'
    })
  } catch (err) {
    if (err && err.code === 11000) {
      const existing = await IntegrationEventModel.findOne({ idempotencyKey })
      return { created: false, event: existing }
    }
    throw err
  }

  if (enqueueFn) {
    await enqueueFn(event)
  } else if (config.ERPNEXT_SYNC_ENABLED) {
    const queue = getErpSyncQueue()
    if (queue) {
      await queue.add(
        JOB_TYPE.SYNC_EVENT,
        { idempotencyKey },
        {
          jobId: idempotencyKey,
          attempts: MAX_ATTEMPTS,
          backoff: { type: 'exponential', delay: 30000 },
          removeOnComplete: 100
        }
      )
    }
  }

  return { created: true, event }
}

module.exports = {
  MAX_ATTEMPTS,
  QUEUE_NAME,
  JOB_TYPE,
  getErpSyncQueue,
  recordIntegrationEvent,
  processIntegrationEvent
}
