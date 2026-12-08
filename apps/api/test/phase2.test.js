const test = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('crypto')
const fs = require('fs')
const path = require('path')

process.env.NODE_ENV = 'development'
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-phase2-secret'
process.env.SUPPORT_API_TOKEN = 'test-support-token'
process.env.SUPPORT_WATCHERS_ENABLED = 'false'
process.env.ERPNEXT_SYNC_ENABLED = 'false'

// Stub side-effect modules before requiring watchers/routes
const mergePath = require.resolve('../graphql/resolvers/merge')
require.cache[mergePath] = {
  id: mergePath,
  filename: mergePath,
  loaded: true,
  exports: {
    transformOrder: async o => ({
      ...(o._doc || o),
      _id: String(o._id || o.id || 'order-1')
    })
  }
}

const pubsubPath = require.resolve('../helpers/pubsub')
require.cache[pubsubPath] = {
  id: pubsubPath,
  filename: pubsubPath,
  loaded: true,
  exports: {
    publishOrder: () => {},
    publishToUser: () => {}
  }
}

const notifPath = require.resolve('../helpers/notifications')
require.cache[notifPath] = {
  id: notifPath,
  filename: notifPath,
  loaded: true,
  exports: {
    sendNotificationToUser: () => {},
    sendNotificationToRider: () => {}
  }
}

const auditPath = require.resolve('../helpers/auditLog')
require.cache[auditPath] = {
  id: auditPath,
  filename: auditPath,
  loaded: true,
  exports: {
    recordAuditLog: async() => {}
  }
}

const {
  computeChatwootIdentityHash,
  signWebhookPayload,
  emitSupportAlert
} = require('../helpers/supportNotifier')
const {
  sweepPendingRestaurantTimeouts,
  sweepUnassignedOrders,
  sweepLateDeliveries,
  sweepStripeOrphans
} = require('../queue/supportWatchers')
const supportRouter = require('../routes/support')
const Order = require('../models/order')
const StripeModel = require('../models/stripe')

test('supportNotifier: computeChatwootIdentityHash and signed emitSupportAlert', async() => {
  const expected = crypto
    .createHmac('sha256', 'chatwoot-secret')
    .update('user-123')
    .digest('hex')
  assert.equal(computeChatwootIdentityHash('user-123', 'chatwoot-secret'), expected)
  assert.throws(() => computeChatwootIdentityHash('', 'secret'), /identifier is required/)
  assert.throws(() => computeChatwootIdentityHash('u1', ''), /CHATWOOT_HMAC_SECRET/)

  const skipped = await emitSupportAlert({
    type: 'ORDER_DELAYED',
    orderId: 'BTB-1',
    webhookUrl: ''
  })
  assert.equal(skipped.sent, false)
  assert.equal(skipped.skipped, true)

  const posted = []
  const fakeHttp = {
    post: async(url, body, opts) => {
      posted.push({ url, body, opts })
      return { status: 200 }
    }
  }
  const sent = await emitSupportAlert({
    type: 'ORDER_DELAYED',
    orderId: 'BTB-1',
    orderMongoId: 'mongo-1',
    customerPhone: '+201012345678',
    payload: { minutesLate: 15 },
    webhookUrl: 'https://n8n.example.com/webhook/alerts',
    webhookSecret: 'hook-secret',
    httpClient: fakeHttp
  })
  assert.equal(sent.sent, true)
  assert.equal(posted.length, 1)
  assert.equal(posted[0].body.type, 'ORDER_DELAYED')
  const expectedSig = signWebhookPayload(JSON.stringify(posted[0].body), 'hook-secret')
  assert.equal(posted[0].opts.headers['X-Noodle-Signature'], `sha256=${expectedSig}`)
})

test('supportWatchers: sweepPendingRestaurantTimeouts warns once at 6m and cancels at 12m', async() => {
  const now = new Date('2026-12-08T12:00:00Z')
  const min6Ago = new Date(now.getTime() - 6 * 60 * 1000)
  const min12Ago = new Date(now.getTime() - 12 * 60 * 1000)

  const warnOrder = {
    _id: 'o-warn',
    orderId: 'BTB-W1',
    orderStatus: 'PENDING',
    paymentStatus: 'PENDING',
    isPickedUp: false,
    user: null,
    customerPhone: '+201000000001',
    restaurant: 'rest-1',
    createdAt: min6Ago,
    isRinged: false,
    supportAlerts: { pendingWarnedAt: null },
    save: async function() { return this }
  }

  const cancelOrder = {
    _id: 'o-cancel',
    orderId: 'BTB-C1',
    orderStatus: 'PENDING',
    paymentStatus: 'PAID',
    paymentMethod: 'STRIPE',
    orderAmount: 180,
    paidAmount: 180,
    isPickedUp: false,
    user: 'user-1',
    restaurant: 'rest-1',
    createdAt: min12Ago,
    statusHistory: [],
    supportAlerts: { pendingWarnedAt: min6Ago },
    save: async function() { return this }
  }

  const alerts = []
  const events = []
  const fakeOrderModel = {
    find: async() =>
      [warnOrder, cancelOrder].filter(o => o.orderStatus === 'PENDING')
  }
  const fakeUserModel = {
    findById: async() => ({ _id: 'user-1', phone: '+201099999999' })
  }

  const firstRun = await sweepPendingRestaurantTimeouts({
    now,
    warnMin: 5,
    cancelMin: 10,
    OrderModel: fakeOrderModel,
    UserModel: fakeUserModel,
    notify: async a => alerts.push(a),
    recordEvent: async e => events.push(e),
    transformOrderFn: async o => o,
    publishOrderFn: () => {},
    publishToUserFn: () => {},
    sendNotificationToUserFn: () => {}
  })

  assert.equal(firstRun.warned, 1)
  assert.equal(firstRun.cancelled, 1)
  assert.ok(warnOrder.supportAlerts.pendingWarnedAt)
  assert.equal(warnOrder.isRinged, true)
  assert.equal(cancelOrder.orderStatus, 'CANCELLED')
  assert.equal(events.length, 1)
  assert.equal(events[0].eventType, 'ORDER_CANCELLED_PAID')
  assert.equal(alerts.length, 2)
  assert.equal(alerts[0].type, 'RESTAURANT_TIMEOUT_WARNING')
  assert.equal(alerts[1].type, 'RESTAURANT_TIMEOUT_CANCELLED')
  assert.equal(alerts[1].customerPhone, '+201099999999')

  // Second run must NOT re-warn or re-cancel
  const secondRun = await sweepPendingRestaurantTimeouts({
    now,
    warnMin: 5,
    cancelMin: 10,
    OrderModel: fakeOrderModel,
    UserModel: fakeUserModel,
    notify: async a => alerts.push(a),
    recordEvent: async e => events.push(e),
    transformOrderFn: async o => o,
    publishOrderFn: () => {},
    publishToUserFn: () => {},
    sendNotificationToUserFn: () => {}
  })
  assert.equal(secondRun.warned, 0)
  assert.equal(secondRun.cancelled, 0)
  assert.equal(alerts.length, 2)
})

test('supportWatchers: sweepUnassignedOrders and sweepLateDeliveries alert once without duplicates', async() => {
  const now = new Date('2026-12-08T12:00:00Z')
  const unassignedOrder = {
    _id: 'o-unassigned',
    orderId: 'BTB-NR1',
    orderStatus: 'ACCEPTED',
    isPickedUp: false,
    rider: null,
    isReadyToPickUp: true,
    customerPhone: '+201011111111',
    restaurant: 'rest-1',
    supportAlerts: { noRiderAlertedAt: null },
    save: async function() { return this }
  }

  const alerts = []
  const fakeUnassignedModel = {
    find: async() =>
      [unassignedOrder].filter(o => !o.supportAlerts.noRiderAlertedAt)
  }

  const nr1 = await sweepUnassignedOrders({
    now,
    OrderModel: fakeUnassignedModel,
    UserModel: { findById: async() => null },
    notify: async a => alerts.push(a)
  })
  const nr2 = await sweepUnassignedOrders({
    now,
    OrderModel: fakeUnassignedModel,
    UserModel: { findById: async() => null },
    notify: async a => alerts.push(a)
  })
  assert.equal(nr1.alerted, 1)
  assert.equal(nr2.alerted, 0)
  assert.equal(alerts[0].type, 'NO_RIDER_AVAILABLE')

  const lateOrder = {
    _id: 'o-late',
    orderId: 'BTB-L1',
    orderStatus: 'PICKED',
    completionTime: new Date(now.getTime() - 18 * 60 * 1000),
    customerPhone: '+201022222222',
    restaurant: 'rest-1',
    rider: 'rider-1',
    supportAlerts: { lateAlertedAt: null },
    save: async function() { return this }
  }
  const fakeLateModel = {
    find: async() => [lateOrder].filter(o => !o.supportAlerts.lateAlertedAt)
  }

  const l1 = await sweepLateDeliveries({
    now,
    graceMin: 10,
    OrderModel: fakeLateModel,
    UserModel: { findById: async() => null },
    notify: async a => alerts.push(a)
  })
  const l2 = await sweepLateDeliveries({
    now,
    graceMin: 10,
    OrderModel: fakeLateModel,
    UserModel: { findById: async() => null },
    notify: async a => alerts.push(a)
  })
  assert.equal(l1.alerted, 1)
  assert.equal(l2.alerted, 0)
  assert.equal(alerts[1].type, 'ORDER_DELAYED')
  assert.equal(alerts[1].payload.minutesLate, 18)
})

test('supportWatchers: sweepStripeOrphans recovers paid orphan session and skips existing/unpaid', async() => {
  const now = new Date('2026-12-08T12:00:00Z')
  const candidates = [
    { orderId: 'BTB-EXISTS', stripeSessionId: 'cs_exists', orderAmount: 100 },
    { orderId: 'BTB-UNPAID', stripeSessionId: 'cs_unpaid', orderAmount: 120 },
    { orderId: 'BTB-ORPHAN', stripeSessionId: 'cs_orphan', orderAmount: 250, restaurant: 'r1' }
  ]

  const recovered = []
  const alerts = []
  const res = await sweepStripeOrphans({
    now,
    StripeRepo: { find: async() => candidates },
    OrderModel: {
      findOne: async({ orderId }) =>
        orderId === 'BTB-EXISTS' ? { _id: 'existing-1', orderId } : null
    },
    retrieveSession: async sid => ({
      id: sid,
      payment_status: sid === 'cs_orphan' ? 'paid' : 'unpaid'
    }),
    recoverOrder: async(sid, orderId) => {
      recovered.push({ sid, orderId })
      return { _id: 'new-order-id', orderId }
    },
    notify: async a => alerts.push(a)
  })

  assert.equal(res.checked, 3)
  assert.equal(res.recovered, 1)
  assert.deepEqual(recovered, [{ sid: 'cs_orphan', orderId: 'BTB-ORPHAN' }])
  assert.equal(alerts[0].type, 'STRIPE_ORPHAN_RECOVERED')
})

test('support route: POST /support/watchers/run executes sweeps and returns summary', async t => {
  const origOrderFind = Order.find
  const origStripeFind = StripeModel.find
  t.after(() => {
    Order.find = origOrderFind
    StripeModel.find = origStripeFind
  })

  Order.find = async() => []
  StripeModel.find = async() => []

  const res = {
    statusCode: 200,
    body: null,
    status(c) {
      this.statusCode = c
      return this
    },
    json(p) {
      this.body = p
      return this
    }
  }
  await supportRouter.handlers.handleRunWatchers(
    { body: { includeStripe: false }, supportActor: { actorType: 'ADMIN', actorId: 'a1' } },
    res
  )
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.ok, true)
  assert.deepEqual(res.body.results.restaurantTimeouts, { warned: 0, cancelled: 0 })
  assert.equal(res.body.results.stripeOrphans.skipped, true)
})

test('integrations: n8n-chatwoot-whatsapp-bot.json is valid and wired to Noodle & Chatwoot', () => {
  const wfPath = path.join(
    __dirname,
    '../integrations/n8n-chatwoot-whatsapp-bot.json'
  )
  const raw = fs.readFileSync(wfPath, 'utf8')
  const wf = JSON.parse(raw)

  assert.ok(Array.isArray(wf.nodes) && wf.nodes.length >= 8)
  assert.ok(wf.connections && typeof wf.connections === 'object')

  const names = new Set(wf.nodes.map(n => n.name))
  assert.ok(names.has('Chatwoot Webhook'))
  assert.ok(names.has('Lookup Customer in Noodle'))
  assert.ok(names.has('Route Intent & Build Reply'))
  assert.ok(names.has('Send Customer Reply'))
  assert.ok(raw.includes('$env.NOODLE_API_URL'))
  assert.ok(raw.includes('$env.SUPPORT_API_TOKEN'))
  assert.ok(raw.includes('$env.CHATWOOT_API_TOKEN'))
})

test('integrations: n8n-noodle-support-alerts.json is valid and posts private Chatwoot ops alerts', () => {
  const wfPath = path.join(
    __dirname,
    '../integrations/n8n-noodle-support-alerts.json'
  )
  const raw = fs.readFileSync(wfPath, 'utf8')
  const wf = JSON.parse(raw)

  assert.ok(Array.isArray(wf.nodes) && wf.nodes.length >= 10)
  assert.ok(wf.connections && typeof wf.connections === 'object')

  const names = new Set(wf.nodes.map(n => n.name))
  assert.ok(names.has('Noodle Alert Webhook'))
  assert.ok(names.has('Compute HMAC Signature'))
  assert.ok(names.has('Verify Signature & Format Alert'))
  assert.ok(names.has('Post Private Ops Alert Note'))
  assert.ok(raw.includes('$env.SUPPORT_WEBHOOK_SECRET'))
  assert.ok(raw.includes('$env.CHATWOOT_API_TOKEN'))
  assert.ok(raw.includes('private: true') || raw.includes('"private": true'))
})

test('integrations: n8n-noodle-watchers-cron.json schedules POST /support/watchers/run', () => {
  const wfPath = path.join(
    __dirname,
    '../integrations/n8n-noodle-watchers-cron.json'
  )
  const raw = fs.readFileSync(wfPath, 'utf8')
  const wf = JSON.parse(raw)

  assert.ok(Array.isArray(wf.nodes) && wf.nodes.length >= 2)
  assert.ok(wf.connections && typeof wf.connections === 'object')

  const names = new Set(wf.nodes.map(n => n.name))
  assert.ok(names.has('Every 3 Minutes'))
  assert.ok(names.has('Run Noodle Support Watchers'))
  assert.ok(raw.includes('$env.NOODLE_API_URL'))
  assert.ok(raw.includes('$env.SUPPORT_API_TOKEN'))
  assert.ok(raw.includes('/support/watchers/run'))
})
