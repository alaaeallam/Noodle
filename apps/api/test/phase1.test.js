const test = require('node:test')
const assert = require('node:assert/strict')

process.env.NODE_ENV = 'development'
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-phase1-secret'
process.env.SUPPORT_API_TOKEN = 'test-support-token'
process.env.ERPNEXT_SYNC_ENABLED = 'false'
process.env.ERPNEXT_ACCOUNT_COD_CLEARING = 'COD Cash Clearing'
process.env.ERPNEXT_ACCOUNT_CARD_CLEARING = 'Card Payment Clearing'
process.env.ERPNEXT_ACCOUNT_RESTAURANT_PAYABLE = 'Creditors'
process.env.ERPNEXT_ACCOUNT_COMMISSION_INCOME = 'Marketplace Commission Income'
process.env.ERPNEXT_ACCOUNT_DELIVERY_INCOME = 'Delivery Fee Income'
process.env.ERPNEXT_ACCOUNT_VAT_PAYABLE = 'VAT Payable'
process.env.ERPNEXT_ACCOUNT_TIPS_PAYABLE = 'Rider Tips Payable'
process.env.ERPNEXT_ACCOUNT_BANK = 'Bank Account'

// Stub side-effect modules before requiring routes/support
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
  buildDeliveredOrderJournalEntry,
  buildPayoutPaymentEntry,
  createErpClient
} = require('../helpers/erpClient')
const {
  recordIntegrationEvent,
  processIntegrationEvent
} = require('../queue/erpSync')
const {
  isSupportAuth,
  normalizePhoneVariants
} = require('../middleware/is-support-auth')
const { sign } = require('../helpers/jwt')
const supportRouter = require('../routes/support')

const Order = require('../models/order')
const User = require('../models/user')
const Restaurant = require('../models/restaurant')
const Rider = require('../models/rider')
const Coupon = require('../models/coupon')
const IntegrationEvent = require('../models/integrationEvent')

const makeMockRes = () => {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code
      return this
    },
    json(payload) {
      this.body = payload
      return this
    }
  }
  return res
}

const chainableList = items => ({
  sort() {
    return this
  },
  limit() {
    return Promise.resolve(items)
  }
})

test('erpClient: buildDeliveredOrderJournalEntry builds balanced COD & STRIPE entries with VAT isolated', () => {
  const codDoc = buildDeliveredOrderJournalEntry({
    idempotencyKey: 'order_delivered:o1',
    payload: {
      orderId: 'BTB-101',
      paymentMethod: 'COD',
      orderAmount: 268.78,
      restaurantId: 'r1',
      restaurantName: 'Koshary El Tahrir',
      deliveredAt: '2026-12-07T12:00:00Z',
      storeEarnings: { totalEarnings: 165.6 },
      platformEarnings: {
        marketplaceCommission: 41.4,
        deliveryCommission: 20,
        tax: 31.78
      },
      riderEarnings: { tip: 10 }
    }
  })

  assert.equal(codDoc.doctype, 'Journal Entry')
  assert.equal(codDoc.custom_noodle_ref, 'order_delivered:o1')
  assert.equal(codDoc.posting_date, '2026-12-07')
  assert.equal(codDoc.accounts[0].account, 'COD Cash Clearing')
  assert.equal(codDoc.accounts[0].debit_in_account_currency, 268.78)

  const totalCredits = codDoc.accounts.reduce(
    (s, a) => s + a.credit_in_account_currency,
    0
  )
  assert.equal(+totalCredits.toFixed(2), 268.78)

  const vatRow = codDoc.accounts.find(a => a.account === 'VAT Payable')
  assert.equal(vatRow.credit_in_account_currency, 31.78)

  const stripeDoc = buildDeliveredOrderJournalEntry({
    idempotencyKey: 'order_delivered:o2',
    payload: {
      orderId: 'BTB-102',
      paymentMethod: 'STRIPE',
      orderAmount: 100,
      restaurantName: 'Burger Place',
      storeEarnings: { totalEarnings: 80 },
      platformEarnings: { marketplaceCommission: 20, deliveryCommission: 0, tax: 0 },
      riderEarnings: { tip: 0 }
    }
  })
  assert.equal(stripeDoc.accounts[0].account, 'Card Payment Clearing')

  assert.throws(
    () =>
      buildDeliveredOrderJournalEntry({
        idempotencyKey: 'order_delivered:bad',
        payload: {
          orderId: 'BTB-BAD',
          orderAmount: 100,
          storeEarnings: { totalEarnings: 50 },
          platformEarnings: { marketplaceCommission: 10, deliveryCommission: 0, tax: 0 },
          riderEarnings: { tip: 0 }
        }
      }),
    /Unbalanced Journal Entry/
  )
})

test('erpClient: buildPayoutPaymentEntry maps STORE to Supplier and RIDER to Employee', () => {
  const storePayout = buildPayoutPaymentEntry({
    idempotencyKey: 'payout_transferred:w1',
    payload: {
      requestId: 'REQ-STORE-1',
      userType: 'STORE',
      partyId: 'rest-1',
      partyName: 'Cairo Kitchen',
      amount: 1500,
      transferredAt: '2026-12-07T15:00:00Z'
    }
  })
  assert.equal(storePayout.doctype, 'Payment Entry')
  assert.equal(storePayout.party_type, 'Supplier')
  assert.equal(storePayout.party, 'Cairo Kitchen')
  assert.equal(storePayout.paid_to, 'Creditors')
  assert.equal(storePayout.paid_amount, 1500)

  const riderPayout = buildPayoutPaymentEntry({
    idempotencyKey: 'payout_transferred:w2',
    payload: {
      requestId: 'REQ-RIDER-1',
      userType: 'RIDER',
      partyId: 'rider-1',
      partyName: 'Ahmed Ali',
      amount: 200
    }
  })
  assert.equal(riderPayout.party_type, 'Employee')
  assert.equal(riderPayout.paid_to, 'Rider Tips Payable')
})

test('erpClient: createErpClient.syncEvent checks custom_noodle_ref before POSTing', async() => {
  let postCalls = 0
  let existingHits = 0
  const fakeHttp = {
    get: async() => {
      if (existingHits > 0) {
        return { data: { data: [{ name: 'ACC-JV-2026-0001', docstatus: 1 }] } }
      }
      return { data: { data: [] } }
    },
    post: async() => {
      postCalls++
      return { data: { data: { name: 'ACC-JV-2026-0001' } } }
    }
  }

  const client = createErpClient({
    url: 'https://erp.example.com',
    apiKey: 'key',
    apiSecret: 'secret',
    httpClient: fakeHttp
  })

  const event = {
    idempotencyKey: 'order_delivered:o1',
    eventType: 'ORDER_DELIVERED',
    payload: {
      orderId: 'BTB-1',
      paymentMethod: 'COD',
      orderAmount: 100,
      restaurantName: 'Rest A',
      storeEarnings: { totalEarnings: 80 },
      platformEarnings: { marketplaceCommission: 20, deliveryCommission: 0, tax: 0 },
      riderEarnings: { tip: 0 }
    }
  }

  const first = await client.syncEvent(event)
  assert.equal(first.alreadyExisted, false)
  assert.equal(first.externalDocName, 'ACC-JV-2026-0001')
  assert.equal(postCalls, 1)

  existingHits = 1
  const second = await client.syncEvent(event)
  assert.equal(second.alreadyExisted, true)
  assert.equal(second.externalDocName, 'ACC-JV-2026-0001')
  assert.equal(postCalls, 1)
})

test('erpSync: recordIntegrationEvent deduplicates and processIntegrationEvent tracks SYNCED/FAILED/DEAD_LETTER', async() => {
  const store = new Map()
  let enqueueCount = 0

  const fakeModel = {
    create: async doc => {
      if (store.has(doc.idempotencyKey)) {
        const dup = new Error('E11000')
        dup.code = 11000
        throw dup
      }
      const row = {
        ...doc,
        attempts: 0,
        status: doc.status || 'PENDING',
        save: async function() {
          store.set(this.idempotencyKey, this)
          return this
        }
      }
      store.set(doc.idempotencyKey, row)
      return row
    },
    findOne: async({ idempotencyKey }) => store.get(idempotencyKey) || null
  }

  const first = await recordIntegrationEvent({
    idempotencyKey: 'order_delivered:o10',
    eventType: 'ORDER_DELIVERED',
    entityType: 'Order',
    entityId: 'o10',
    orderId: 'BTB-10',
    payload: { orderAmount: 100 },
    IntegrationEventModel: fakeModel,
    enqueueFn: async() => {
      enqueueCount++
    }
  })
  assert.equal(first.created, true)
  assert.equal(enqueueCount, 1)

  const dup = await recordIntegrationEvent({
    idempotencyKey: 'order_delivered:o10',
    eventType: 'ORDER_DELIVERED',
    entityType: 'Order',
    entityId: 'o10',
    orderId: 'BTB-10',
    payload: { orderAmount: 100 },
    IntegrationEventModel: fakeModel,
    enqueueFn: async() => {
      enqueueCount++
    }
  })
  assert.equal(dup.created, false)
  assert.equal(enqueueCount, 1)

  // Failure transitions FAILED then DEAD_LETTER at maxAttempts = 2
  await assert.rejects(
    () =>
      processIntegrationEvent('order_delivered:o10', {
        IntegrationEventModel: fakeModel,
        erpClient: {
          syncEvent: async() => {
            throw new Error('ERP timeout')
          }
        },
        maxAttempts: 2
      }),
    /ERP timeout/
  )
  assert.equal(store.get('order_delivered:o10').status, 'FAILED')
  assert.equal(store.get('order_delivered:o10').attempts, 1)

  await assert.rejects(
    () =>
      processIntegrationEvent('order_delivered:o10', {
        IntegrationEventModel: fakeModel,
        erpClient: {
          syncEvent: async() => {
            throw new Error('ERP still down')
          }
        },
        maxAttempts: 2
      }),
    /ERP still down/
  )
  assert.equal(store.get('order_delivered:o10').status, 'DEAD_LETTER')
  assert.equal(store.get('order_delivered:o10').attempts, 2)

  // Success transitions to SYNCED, and subsequent run skips
  const synced = await processIntegrationEvent('order_delivered:o10', {
    IntegrationEventModel: fakeModel,
    erpClient: {
      syncEvent: async() => ({
        externalDocType: 'Journal Entry',
        externalDocName: 'ACC-JV-99',
        alreadyExisted: false
      })
    },
    maxAttempts: 2
  })
  assert.equal(synced.synced, true)
  assert.equal(store.get('order_delivered:o10').status, 'SYNCED')
  assert.equal(store.get('order_delivered:o10').externalDocName, 'ACC-JV-99')

  const skipped = await processIntegrationEvent('order_delivered:o10', {
    IntegrationEventModel: fakeModel,
    erpClient: { syncEvent: async() => { throw new Error('Should not run') } }
  })
  assert.equal(skipped.skipped, true)
})

test('is-support-auth: normalizePhoneVariants handles EG and KSA formats and auth enforces roles', () => {
  const eg = normalizePhoneVariants('+20 101-234-5678')
  assert.ok(eg.includes('+201012345678'))
  assert.ok(eg.includes('201012345678'))
  assert.ok(eg.includes('01012345678'))

  const ksa = normalizePhoneVariants('0501234567')
  assert.ok(ksa.includes('+966501234567'))
  assert.ok(ksa.includes('966501234567'))

  // Missing token -> 401
  const res401 = makeMockRes()
  isSupportAuth({ headers: {} }, res401, () => assert.fail('Should not call next'))
  assert.equal(res401.statusCode, 401)

  // Wrong token -> 401
  const resWrong = makeMockRes()
  isSupportAuth(
    { headers: { authorization: 'Bearer wrong-token' } },
    resWrong,
    () => assert.fail('Should not call next')
  )
  assert.equal(resWrong.statusCode, 401)

  // USER JWT -> 403
  const userJwt = sign({ userId: 'u1', userType: 'USER' })
  const res403 = makeMockRes()
  isSupportAuth(
    { headers: { authorization: `Bearer ${userJwt}` } },
    res403,
    () => assert.fail('Should not call next')
  )
  assert.equal(res403.statusCode, 403)

  // Valid SUPPORT_API_TOKEN -> SUPPORT_BOT
  let nextBot = false
  const botReq = {
    headers: {
      authorization: 'Bearer test-support-token',
      'x-support-agent': 'n8n-whatsapp'
    }
  }
  isSupportAuth(botReq, makeMockRes(), () => {
    nextBot = true
  })
  assert.equal(nextBot, true)
  assert.equal(botReq.supportActor.actorType, 'SUPPORT_BOT')
  assert.equal(botReq.supportActor.actorId, 'n8n-whatsapp')

  // Valid ADMIN JWT -> ADMIN
  let nextAdmin = false
  const adminJwt = sign({ userId: 'admin-1', userType: 'ADMIN' })
  const adminReq = { headers: { authorization: `Bearer ${adminJwt}` } }
  isSupportAuth(adminReq, makeMockRes(), () => {
    nextAdmin = true
  })
  assert.equal(nextAdmin, true)
  assert.equal(adminReq.supportActor.actorType, 'ADMIN')
  assert.equal(adminReq.supportActor.actorId, 'admin-1')
})

test('support routes: customer lookup, privacy redaction, cancellation, coupon, and ERP retry', async t => {
  const origUserFindOne = User.findOne
  const origUserFindById = User.findById
  const origOrderFind = Order.find
  const origOrderFindOne = Order.findOne
  const origOrderFindById = Order.findById
  const origRestFind = Restaurant.find
  const origRestFindById = Restaurant.findById
  const origRiderFind = Rider.find
  const origRiderFindById = Rider.findById
  const origCouponCreate = Coupon.create
  const origEventFind = IntegrationEvent.find
  const origEventFindById = IntegrationEvent.findById
  const origEventAggregate = IntegrationEvent.aggregate
  const origEventCreate = IntegrationEvent.create
  const origEventFindOne = IntegrationEvent.findOne

  t.after(() => {
    User.findOne = origUserFindOne
    User.findById = origUserFindById
    Order.find = origOrderFind
    Order.findOne = origOrderFindOne
    Order.findById = origOrderFindById
    Restaurant.find = origRestFind
    Restaurant.findById = origRestFindById
    Rider.find = origRiderFind
    Rider.findById = origRiderFindById
    Coupon.create = origCouponCreate
    IntegrationEvent.find = origEventFind
    IntegrationEvent.findById = origEventFindById
    IntegrationEvent.aggregate = origEventAggregate
    IntegrationEvent.create = origEventCreate
    IntegrationEvent.findOne = origEventFindOne
  })

  // 1. GET /customers/by-phone
  User.findOne = async() => ({
    _id: 'u1',
    name: 'Mona',
    email: 'mona@example.com',
    phone: '+201012345678'
  })
  const pastTime = new Date(Date.now() - 10 * 60 * 1000)
  const activeOrder = {
    _id: '507f1f77bcf86cd799439011',
    orderId: 'BTB-200',
    user: 'u1',
    orderStatus: 'PICKED',
    paymentMethod: 'COD',
    paymentStatus: 'PENDING',
    orderAmount: 150,
    restaurant: 'rest-1',
    rider: 'rider-1',
    completionTime: pastTime,
    deliveryAddress: { deliveryAddress: 'Maadi, Cairo' },
    items: [{ title: 'Noodles' }]
  }
  Order.find = () => chainableList([activeOrder])
  Restaurant.find = async() => [{ _id: 'rest-1', name: 'Noodle House', phone: '012000' }]
  Rider.find = async() => [{ _id: 'rider-1', name: 'Karim', phone: '011111' }]

  const customerRes = makeMockRes()
  await supportRouter.handlers.handleGetCustomerByPhone(
    { query: { phone: '01012345678' } },
    customerRes
  )
  assert.equal(customerRes.statusCode, 200)
  assert.equal(customerRes.body.found, true)
  assert.equal(customerRes.body.activeOrders.length, 1)
  assert.equal(customerRes.body.activeOrders[0].isLate, true)
  assert.equal(customerRes.body.activeOrders[0].statusLabelAr, 'الطلب في الطريق إليك')

  // 2. GET /orders/by-number/:orderId privacy redaction for bot
  Order.findOne = async() => activeOrder
  Restaurant.findById = async() => ({ _id: 'rest-1', name: 'Noodle House' })
  Rider.findById = async() => ({ _id: 'rider-1', name: 'Karim', phone: '011111' })
  User.findById = async() => ({ _id: 'u1', phone: '+201012345678' })

  const redactedRes = makeMockRes()
  await supportRouter.handlers.handleGetOrderByNumber(
    {
      params: { orderId: 'BTB-200' },
      query: { phone: '01099999999' },
      supportActor: { actorType: 'SUPPORT_BOT' }
    },
    redactedRes
  )
  assert.equal(redactedRes.body.ownershipVerified, false)
  assert.equal(redactedRes.body.order.redacted, true)
  assert.equal(redactedRes.body.order.deliveryAddress, undefined)
  assert.equal(redactedRes.body.order.rider.phone, undefined)

  const verifiedRes = makeMockRes()
  await supportRouter.handlers.handleGetOrderByNumber(
    {
      params: { orderId: 'BTB-200' },
      query: { phone: '01012345678' },
      supportActor: { actorType: 'SUPPORT_BOT' }
    },
    verifiedRes
  )
  assert.equal(verifiedRes.body.ownershipVerified, true)
  assert.equal(verifiedRes.body.order.redacted, false)
  assert.equal(verifiedRes.body.order.deliveryAddress.deliveryAddress, 'Maadi, Cairo')
  assert.equal(verifiedRes.body.order.rider.phone, '011111')

  // 3. POST /orders/:id/cancel: ACCEPTED requires handoff; PENDING + PAID emits ORDER_CANCELLED_PAID
  Order.findById = async() => ({
    _id: '507f1f77bcf86cd799439012',
    orderId: 'BTB-201',
    orderStatus: 'ACCEPTED',
    paymentStatus: 'PENDING'
  })
  const acceptedCancelRes = makeMockRes()
  await supportRouter.handlers.handleCancelOrder(
    {
      params: { id: '507f1f77bcf86cd799439012' },
      body: { reason: 'changed mind' },
      supportActor: { actorType: 'SUPPORT_BOT', actorId: 'n8n' }
    },
    acceptedCancelRes
  )
  assert.equal(acceptedCancelRes.statusCode, 409)
  assert.equal(acceptedCancelRes.body.requiresHandoff, true)

  const recordedCancelEvents = []
  IntegrationEvent.create = async doc => {
    recordedCancelEvents.push(doc)
    return doc
  }
  Order.findById = async() => ({
    _id: '507f1f77bcf86cd799439013',
    orderId: 'BTB-202',
    orderStatus: 'PENDING',
    paymentStatus: 'PAID',
    paymentMethod: 'STRIPE',
    orderAmount: 220,
    paidAmount: 220,
    statusHistory: [],
    save: async function() { return this }
  })
  const pendingPaidCancelRes = makeMockRes()
  await supportRouter.handlers.handleCancelOrder(
    {
      params: { id: '507f1f77bcf86cd799439013' },
      body: { reason: 'delay' },
      supportActor: { actorType: 'SUPPORT_BOT', actorId: 'n8n' }
    },
    pendingPaidCancelRes
  )
  assert.equal(pendingPaidCancelRes.statusCode, 200)
  assert.equal(pendingPaidCancelRes.body.cancelled, true)
  assert.equal(pendingPaidCancelRes.body.refundRequired, true)
  assert.equal(recordedCancelEvents.length, 1)
  assert.equal(recordedCancelEvents[0].eventType, 'ORDER_CANCELLED_PAID')

  // 4. POST /orders/:id/compensation-coupon
  const badCouponRes = makeMockRes()
  await supportRouter.handlers.handleCreateCompensationCoupon(
    { params: { id: '507f1f77bcf86cd799439013' }, body: { discountPercent: 80 } },
    badCouponRes
  )
  assert.equal(badCouponRes.statusCode, 400)

  Coupon.create = async doc => ({ _id: 'c1', ...doc })
  const goodCouponRes = makeMockRes()
  await supportRouter.handlers.handleCreateCompensationCoupon(
    {
      params: { id: '507f1f77bcf86cd799439013' },
      body: { discountPercent: 20, reason: 'Late order' }
    },
    goodCouponRes
  )
  assert.equal(goodCouponRes.statusCode, 201)
  assert.equal(goodCouponRes.body.coupon.discount, 20)
  assert.match(goodCouponRes.body.coupon.title, /^COMP-BTB-202-[0-9A-F]{4}$/)

  // 5. POST /erp/events/:id/retry
  IntegrationEvent.findById = async() => ({
    _id: 'e1',
    status: 'SYNCED',
    idempotencyKey: 'order_delivered:1'
  })
  const retrySyncedRes = makeMockRes()
  await supportRouter.handlers.handleRetryErpEvent(
    { params: { id: 'e1' } },
    retrySyncedRes
  )
  assert.equal(retrySyncedRes.statusCode, 409)

  const failedEvent = {
    _id: 'e2',
    status: 'FAILED',
    lastError: 'timeout',
    idempotencyKey: 'order_delivered:2',
    save: async function() { return this }
  }
  IntegrationEvent.findById = async() => failedEvent
  const retryFailedRes = makeMockRes()
  await supportRouter.handlers.handleRetryErpEvent(
    { params: { id: 'e2' } },
    retryFailedRes
  )
  assert.equal(retryFailedRes.statusCode, 200)
  assert.equal(retryFailedRes.body.retried, true)
  assert.equal(failedEvent.status, 'PENDING')
  assert.equal(failedEvent.lastError, null)
})
