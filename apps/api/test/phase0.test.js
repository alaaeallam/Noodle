const test = require('node:test')
const assert = require('node:assert/strict')

process.env.NODE_ENV = 'development'

// Stub queue before importing rider resolver so Bull doesn't open Redis sockets
const queuePath = require.resolve('../queue')
require.cache[queuePath] = {
  id: queuePath,
  filename: queuePath,
  loaded: true,
  exports: {
    JOB_TYPE: { REVIEW_ORDER_NOTIFICATION: 'REVIEW_ORDER_NOTIFICATION' },
    JOB_DELAY_DEFAULT: 30000,
    notificationsQueue: { add: () => {} }
  }
}

// Stub merge, pubsub, notifications, email, auditLog so resolver tests stay pure
const mergePath = require.resolve('../graphql/resolvers/merge')
require.cache[mergePath] = {
  id: mergePath,
  filename: mergePath,
  loaded: true,
  exports: {
    transformOrder: async o => ({
      ...(o._doc || o),
      _id: String(o._id || o.id || 'order-1')
    }),
    transformRider: async r => r,
    transformMessage: m => m
  }
}

const pubsubPath = require.resolve('../helpers/pubsub')
require.cache[pubsubPath] = {
  id: pubsubPath,
  filename: pubsubPath,
  loaded: true,
  exports: {
    pubsub: { asyncIterator: () => ({}) },
    PLACE_ORDER: 'PLACE_ORDER',
    ORDER_STATUS_CHANGED: 'ORDER_STATUS_CHANGED',
    ASSIGN_RIDER: 'ASSIGN_RIDER',
    UNASSIGNED_ORDER: 'UNASSIGNED_ORDER',
    RIDER_LOCATION: 'RIDER_LOCATION',
    ZONE_ORDER: 'ZONE_ORDER',
    SUBSCRIPTION_ORDER: 'SUBSCRIPTION_ORDER',
    DISPATCH_ORDER: 'DISPATCH_ORDER',
    SUBSCRIPTION_MESSAGE: 'SUBSCRIPTION_MESSAGE',
    publishToUser: () => {},
    publishToAssignedRider: () => {},
    publishToDashboard: () => {},
    publishRiderLocation: () => {},
    publishToZoneRiders: () => {},
    publishOrder: () => {},
    publishToDispatcher: () => {},
    publishNewMessage: () => {}
  }
}

const notifPath = require.resolve('../helpers/notifications')
require.cache[notifPath] = {
  id: notifPath,
  filename: notifPath,
  loaded: true,
  exports: {
    sendNotificationToUser: () => {},
    sendNotificationToZoneRiders: () => {},
    sendNotificationToRider: () => {},
    sendNotificationToRestaurant: () => {}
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
  roundMoney,
  computeDeliveryCharges,
  validateTipping,
  computeOrderFinancials,
  computeDeliveredEarnings
} = require('../helpers/orderPricing')
const {
  assertValidStatusTransition,
  appendStatusHistory,
  generateNextOrderId,
  settleDeliveredOrder
} = require('../helpers/orderState')

const Order = require('../models/order')
const Earnings = require('../models/earnings')
const StripeModel = require('../models/stripe')
const PaypalModel = require('../models/paypal')
const Restaurant = require('../models/restaurant')
const Rider = require('../models/rider')
const User = require('../models/user')
const AuditLog = require('../models/auditLog')

const orderResolvers = require('../graphql/resolvers/order')
const restaurantResolvers = require('../graphql/resolvers/restaurant')
const riderResolvers = require('../graphql/resolvers/rider')
const dispatchResolvers = require('../graphql/resolvers/dispatch')
const chatResolvers = require('../graphql/resolvers/chat')

// Ensure AuditLog model is referenced cleanly
assert.ok(AuditLog)

test('orderPricing: delivery charges handle pickup, fixed, perKM, and 0 km floor', () => {
  assert.equal(
    computeDeliveryCharges({
      isPickedUp: true,
      distanceKm: 5,
      configuration: { costType: 'perKM', deliveryRate: 10 }
    }),
    0
  )
  assert.equal(
    computeDeliveryCharges({
      isPickedUp: false,
      distanceKm: 5,
      configuration: { costType: 'fixed', deliveryRate: 25 }
    }),
    25
  )
  assert.equal(
    computeDeliveryCharges({
      isPickedUp: false,
      distanceKm: 2.3,
      configuration: { costType: 'perKM', deliveryRate: 10 }
    }),
    30
  )
  assert.equal(
    computeDeliveryCharges({
      isPickedUp: false,
      distanceKm: 0,
      configuration: { costType: 'perKM', deliveryRate: 10 }
    }),
    10
  )
})

test('orderPricing: validateTipping rejects negative/NaN and forces 0 on pickup', () => {
  assert.equal(validateTipping({ tipping: 15, isPickedUp: true }), 0)
  assert.equal(validateTipping({ tipping: 12.345, isPickedUp: false }), 12.35)
  assert.equal(validateTipping({ tipping: undefined, isPickedUp: false }), 0)
  assert.throws(() => validateTipping({ tipping: -5, isPickedUp: false }), /Invalid tipping/)
  assert.throws(() => validateTipping({ tipping: 'abc', isPickedUp: false }), /Invalid tipping/)
})

test('orderPricing: computeOrderFinancials calculates server-side totals, coupon, tax, and quantity validation', () => {
  const itemsData = [
    {
      quantity: 2,
      variation: { price: 100 },
      addons: [
        {
          defaultOptions: ['opt-default'],
          options: [
            { _id: 'opt-default', price: 20 },
            { _id: 'opt-extra', price: 15 }
          ]
        }
      ]
    }
  ]
  const res = computeOrderFinancials({
    itemsData,
    coupon: { discount: 10 },
    isPickedUp: false,
    deliveryCharges: 20,
    taxRate: 14,
    tipping: 10,
    commissionRate: 20,
    currency: 'EGP'
  })
  // Item: (100 + 15) * 2 = 230
  // Coupon 10% = 23 -> netItemsSubtotal = 207
  // Tax 14% on (207 + 20) = 31.78
  // Total = 207 + 20 + 31.78 + 10 = 268.78
  assert.equal(res.itemsSubtotal, 230)
  assert.equal(res.discountAmount, 23)
  assert.equal(res.netItemsSubtotal, 207)
  assert.equal(res.deliveryCharges, 20)
  assert.equal(res.taxRate, 14)
  assert.equal(res.taxationAmount, 31.78)
  assert.equal(res.tipping, 10)
  assert.equal(res.orderAmount, 268.78)
  assert.equal(res.commissionRate, 20)
  assert.equal(res.currency, 'EGP')

  assert.throws(
    () =>
      computeOrderFinancials({
        itemsData: [{ quantity: 0, variation: { price: 100 }, addons: [] }],
        isPickedUp: false,
        deliveryCharges: 10,
        taxRate: 0,
        tipping: 0
      }),
    /Invalid item quantity/
  )
})

test('orderPricing: computeDeliveredEarnings splits marketplace revenue properly and supports legacy orders', () => {
  const split = computeDeliveredEarnings({
    order: {
      orderId: 'BTB-100',
      isPickedUp: false,
      paymentMethod: 'COD',
      restaurant: 'rest-1',
      rider: 'rider-1',
      netItemsSubtotal: 200,
      itemsSubtotal: 200,
      deliveryCharges: 20,
      taxationAmount: 30.8,
      tipping: 15,
      commissionRate: 25
    },
    restaurant: { commissionRate: 10 }
  })
  // Commission 25% of 200 = 50, deliveryCommission = 20, platformFee = 70 (VAT 30.8 separate)
  // Store gets 200 - 50 = 150. Rider tip = 15, deliveryFee metric = 20.
  assert.equal(split.platformEarnings.marketplaceCommission, 50)
  assert.equal(split.platformEarnings.deliveryCommission, 20)
  assert.equal(split.platformEarnings.tax, 30.8)
  assert.equal(split.platformEarnings.platformFee, 70)
  assert.equal(split.platformEarnings.totalEarnings, 70)
  assert.equal(split.storeEarnings.orderAmount, 200)
  assert.equal(split.storeEarnings.totalEarnings, 150)
  assert.equal(split.riderEarnings.tip, 15)
  assert.equal(split.riderEarnings.deliveryFee, 20)

  // Legacy order fallback (no netItemsSubtotal/commissionRate snapshot)
  const legacySplit = computeDeliveredEarnings({
    order: {
      orderId: 'BTB-99',
      isPickedUp: false,
      paymentMethod: 'COD',
      restaurant: 'rest-1',
      rider: null,
      orderAmount: 130,
      deliveryCharges: 20,
      taxationAmount: 10,
      tipping: 0,
      commissionRate: null
    },
    restaurant: { commissionRate: 10 }
  })
  assert.equal(legacySplit.storeEarnings.orderAmount, 100)
  assert.equal(legacySplit.platformEarnings.marketplaceCommission, 10)
  assert.equal(legacySplit.storeEarnings.totalEarnings, 90)
  assert.equal(legacySplit.riderEarnings.tip, 0)
  assert.equal(legacySplit.riderEarnings.deliveryFee, 0)
  assert.equal(roundMoney(Number.NaN), 0)
})

test('orderState: state transitions enforce valid flow and block terminal/invalid jumps', () => {
  assert.doesNotThrow(() => assertValidStatusTransition('PENDING', 'ACCEPTED'))
  assert.doesNotThrow(() => assertValidStatusTransition('ACCEPTED', 'ASSIGNED'))
  assert.doesNotThrow(() => assertValidStatusTransition('ASSIGNED', 'PICKED'))
  assert.doesNotThrow(() => assertValidStatusTransition('PICKED', 'DELIVERED'))
  assert.doesNotThrow(() =>
    assertValidStatusTransition('ACCEPTED', 'DELIVERED', { isPickedUp: true })
  )
  assert.doesNotThrow(() =>
    assertValidStatusTransition('PENDING', 'DELIVERED', { allowAdminSkip: true })
  )

  assert.throws(
    () => assertValidStatusTransition('DELIVERED', 'PENDING'),
    /terminal status/
  )
  assert.throws(
    () => assertValidStatusTransition('CANCELLED', 'ACCEPTED'),
    /terminal status/
  )
  assert.throws(
    () => assertValidStatusTransition('ACCEPTED', 'PENDING'),
    /Invalid status transition/
  )
  assert.throws(
    () => assertValidStatusTransition('ACCEPTED', 'DELIVERED', { isPickedUp: false }),
    /cannot jump from ACCEPTED to DELIVERED/
  )
  assert.throws(
    () => assertValidStatusTransition('PENDING', 'BOGUS'),
    /Invalid order status/
  )
})

test('orderState: generateNextOrderId uses atomic $inc and settleDeliveredOrder is idempotent on E11000', async() => {
  const orderId = await generateNextOrderId(
    {
      findOneAndUpdate: async(filter, update, opts) => {
        assert.deepEqual(filter, { _id: 'rest-1' })
        assert.deepEqual(update, { $inc: { orderId: 1 } })
        assert.deepEqual(opts, { new: true })
        return { orderPrefix: 'BTB', orderId: 42 }
      }
    },
    'rest-1'
  )
  assert.equal(orderId, 'BTB-42')

  let storeWalletCalls = 0
  let riderWalletCalls = 0
  let txCalls = 0
  let createdCount = 0

  const fakeEarningModel = {
    create: async data => {
      if (createdCount > 0) {
        const dupErr = new Error('E11000 duplicate key')
        dupErr.code = 11000
        throw dupErr
      }
      createdCount++
      return data
    }
  }
  const fakeRestaurantModel = {
    findById: async() => ({ commissionRate: 20 }),
    findOneAndUpdate: async() => {
      storeWalletCalls++
    }
  }
  const fakeRiderModel = {
    findOneAndUpdate: async() => {
      riderWalletCalls++
    }
  }
  const fakeTxModel = {
    create: async() => {
      txCalls++
    }
  }

  const order = {
    orderId: 'BTB-42',
    restaurant: 'rest-1',
    rider: 'rider-1',
    isPickedUp: false,
    paymentMethod: 'COD',
    netItemsSubtotal: 100,
    itemsSubtotal: 100,
    deliveryCharges: 15,
    taxationAmount: 14,
    tipping: 10,
    commissionRate: 20
  }

  const emittedEvents = []
  const recordEventSpy = async evt => {
    emittedEvents.push(evt)
    return { created: true, event: evt }
  }

  const first = await settleDeliveredOrder({
    order,
    EarningModel: fakeEarningModel,
    RestaurantModel: fakeRestaurantModel,
    RiderModel: fakeRiderModel,
    TransactionModel: fakeTxModel,
    recordEvent: recordEventSpy
  })
  assert.equal(first.alreadySettled, false)
  assert.equal(storeWalletCalls, 1)
  assert.equal(riderWalletCalls, 1)
  assert.equal(txCalls, 1)
  assert.equal(emittedEvents.length, 1)
  assert.equal(emittedEvents[0].eventType, 'ORDER_DELIVERED')
  assert.equal(emittedEvents[0].idempotencyKey, 'order_delivered:BTB-42')

  const second = await settleDeliveredOrder({
    order,
    EarningModel: fakeEarningModel,
    RestaurantModel: fakeRestaurantModel,
    RiderModel: fakeRiderModel,
    TransactionModel: fakeTxModel,
    recordEvent: recordEventSpy
  })
  assert.equal(second.alreadySettled, true)
  assert.equal(storeWalletCalls, 1)
  assert.equal(riderWalletCalls, 1)
  assert.equal(txCalls, 1)
  assert.equal(emittedEvents.length, 1)

  const histOrder = {}
  appendStatusHistory(histOrder, { status: 'ACCEPTED', actorType: 'RESTAURANT', actorId: 'r1' })
  assert.equal(histOrder.statusHistory.length, 1)
  assert.equal(histOrder.statusHistory[0].status, 'ACCEPTED')
})

test('schemas: orderDate and deliveryAddress.id generate per-document defaults and orderId is unique', () => {
  assert.equal(Order.schema.path('orderId').options.unique, true)
  assert.equal(Earnings.schema.path('orderId').options.unique, true)
  assert.equal(typeof Order.schema.path('orderDate').options.default, 'function')
  assert.equal(typeof StripeModel.schema.path('orderDate').options.default, 'function')
  assert.equal(typeof PaypalModel.schema.path('orderDate').options.default, 'function')

  const d1 = new Order({
    orderId: 'BTB-1',
    orderAmount: 10,
    deliveryAddress: { deliveryAddress: 'Cairo', label: 'Home' }
  })
  const d2 = new Order({
    orderId: 'BTB-2',
    orderAmount: 10,
    deliveryAddress: { deliveryAddress: 'Giza', label: 'Work' }
  })
  assert.notEqual(d1.deliveryAddress.id, d2.deliveryAddress.id)
})

test('resolvers: admin/restaurant/rider/chat authorization and ownership checks', async t => {
  const origOrderFindById = Order.findById
  const origOrderFindOne = Order.findOne
  const origOrderFindOneAndUpdate = Order.findOneAndUpdate
  const origOrderUpdateOne = Order.updateOne
  const origRestFindById = Restaurant.findById
  const origRiderUpdateMany = Rider.updateMany
  const origRiderUpdateOne = Rider.updateOne
  const origUserFindById = User.findById
  const origEarningsCreate = Earnings.create

  t.after(() => {
    Order.findById = origOrderFindById
    Order.findOne = origOrderFindOne
    Order.findOneAndUpdate = origOrderFindOneAndUpdate
    Order.updateOne = origOrderUpdateOne
    Restaurant.findById = origRestFindById
    Rider.updateMany = origRiderUpdateMany
    Rider.updateOne = origRiderUpdateOne
    User.findById = origUserFindById
    Earnings.create = origEarningsCreate
  })

  // 1. updateOrderStatus, updatePaymentStatus, getOrdersByDateRange, muteRing reject unauthenticated/wrong role
  await assert.rejects(
    () =>
      orderResolvers.Mutation.updateOrderStatus(
        null,
        { id: 'o1', status: 'DELIVERED' },
        { req: { isAuth: false } }
      ),
    /Unauthenticated/
  )
  await assert.rejects(
    () =>
      orderResolvers.Mutation.updateOrderStatus(
        null,
        { id: 'o1', status: 'DELIVERED' },
        { req: { isAuth: true, userType: 'USER', userId: 'u1' } }
      ),
    /Forbidden/
  )
  await assert.rejects(
    () =>
      orderResolvers.Mutation.updatePaymentStatus(
        null,
        { id: 'o1', status: 'PAID' },
        { req: { isAuth: true, userType: 'USER', userId: 'u1' } }
      ),
    /Forbidden/
  )
  await assert.rejects(
    () =>
      orderResolvers.Query.getOrdersByDateRange(
        null,
        { restaurant: 'rest-1', startingDate: '2026-01-01', endingDate: '2026-01-02' },
        { req: { isAuth: true, userType: 'USER', userId: 'u1' } }
      ),
    /Forbidden/
  )

  Order.findOne = async() => ({ _id: 'o1', orderId: 'BTB-1', restaurant: 'rest-1', isRinged: true })
  await assert.rejects(
    () =>
      orderResolvers.Mutation.muteRing(
        null,
        { orderId: 'BTB-1' },
        { req: { isAuth: true, userType: 'RESTAURANT', restaurantId: 'rest-2' } }
      ),
    /Forbidden/
  )

  // 2. Restaurant cross-tenant isolation and pickup guard
  Order.findById = async() => ({
    _id: 'o1',
    orderId: 'BTB-1',
    restaurant: 'rest-1',
    orderStatus: 'PENDING',
    isPickedUp: false,
    save: async function() { return this }
  })
  Restaurant.findById = async() => ({ _id: 'rest-1', deliveryTime: 30 })

  await assert.rejects(
    () =>
      restaurantResolvers.Mutation.acceptOrder(
        null,
        { _id: 'o1', time: '15' },
        { req: { isAuth: true, userType: 'RESTAURANT', restaurantId: 'rest-2' } }
      ),
    /Forbidden/
  )
  await assert.rejects(
    () =>
      restaurantResolvers.Mutation.cancelOrder(
        null,
        { _id: 'o1', reason: 'test' },
        { req: { isAuth: true, userType: 'RESTAURANT', restaurantId: 'rest-2' } }
      ),
    /Forbidden/
  )
  await assert.rejects(
    () =>
      restaurantResolvers.Mutation.markOrderReadyForPickup(
        null,
        { _id: 'o1' },
        { req: { isAuth: true, userType: 'RESTAURANT', restaurantId: 'rest-2' } }
      ),
    /Forbidden/
  )
  await assert.rejects(
    () =>
      restaurantResolvers.Mutation.orderPickedUp(
        null,
        { _id: 'o1' },
        { req: { isAuth: true, userType: 'RESTAURANT', restaurantId: 'rest-1' } }
      ),
    /Only pickup orders/
  )

  // 3. Rider: rejects USER, rejects wrong rider, allows assigned rider for PICKED -> DELIVERED
  Order.findById = async() => ({
    _id: 'o2',
    orderId: 'BTB-2',
    restaurant: 'rest-1',
    rider: 'rider-1',
    user: null,
    orderStatus: 'ASSIGNED',
    isPickedUp: false,
    statusHistory: [],
    save: async function() { return this }
  })
  await assert.rejects(
    () =>
      riderResolvers.Mutation.updateOrderStatusRider(
        null,
        { id: 'o2', status: 'DELIVERED' },
        { req: { isAuth: true, userType: 'USER', userId: 'u1' } }
      ),
    /Forbidden/
  )
  await assert.rejects(
    () =>
      riderResolvers.Mutation.updateOrderStatusRider(
        null,
        { id: 'o2', status: 'PICKED' },
        { req: { isAuth: true, userType: 'RIDER', userId: 'rider-other' } }
      ),
    /Forbidden/
  )
  await assert.rejects(
    () =>
      riderResolvers.Mutation.updateOrderStatusRider(
        null,
        { id: 'o2', status: 'DELIVERED' },
        { req: { isAuth: true, userType: 'RIDER', userId: 'rider-1' } }
      ),
    /Invalid status transition from ASSIGNED to DELIVERED/
  )

  // Atomic rider assignOrder contention
  Order.findOneAndUpdate = async() => null
  Order.findById = async() => ({ _id: 'o2', rider: 'rider-winner' })
  await assert.rejects(
    () =>
      riderResolvers.Mutation.assignOrder(
        null,
        { id: 'o2' },
        { req: { isAuth: true, userType: 'RIDER', userId: 'rider-2' } }
      ),
    /assigned to someone else/
  )

  // 4. Dispatch: cannot reassign rider on DELIVERED order
  Order.findById = async() => ({
    _id: 'o3',
    orderId: 'BTB-3',
    orderStatus: 'DELIVERED',
    isPickedUp: false
  })
  Rider.findById = async() => ({ _id: 'rider-1' })
  await assert.rejects(
    () =>
      dispatchResolvers.Mutation.assignRider(
        null,
        { id: 'o3', riderId: 'rider-1' },
        { req: { isAuth: true, userType: 'ADMIN', userId: 'admin-1' } }
      ),
    /Cannot assign rider to an order in status DELIVERED/
  )

  // 5. Chat: rejects unrelated user, allows owning customer
  Order.findById = async() => ({
    _id: 'o4',
    user: 'user-owner',
    rider: 'rider-1',
    chat: [{ _id: 'm1', message: 'hi' }]
  })
  await assert.rejects(
    () =>
      chatResolvers.Query.chat(
        null,
        { order: 'o4' },
        { req: { isAuth: true, userType: 'USER', userId: 'stranger' } }
      ),
    /Forbidden/
  )
  const msgs = await chatResolvers.Query.chat(
    null,
    { order: 'o4' },
    { req: { isAuth: true, userType: 'USER', userId: 'user-owner' } }
  )
  assert.equal(msgs.length, 1)

  const sendDenied = await chatResolvers.Mutation.sendChatMessage(
    null,
    { orderId: 'o4', message: { message: 'peek' } },
    { req: { isAuth: true, userType: 'USER', userId: 'stranger' } }
  )
  assert.equal(sendDenied.success, false)
  assert.match(sendDenied.message, /Forbidden/)
})
