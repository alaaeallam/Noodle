const test = require('node:test')
const assert = require('node:assert/strict')

const {
  computePaymobHmac,
  verifyPaymobHmac,
  buildPaymobIntentionPayload,
  createPaymobClient
} = require('../helpers/paymobClient')
const { createHandleWebhook, createHandleCreateIntention } = require('../routes/paymob').handlers
const {
  recordCodCollection,
  recordCodHandover,
  getRiderCodSummary
} = require('../helpers/codLedger')
const {
  generateDeliveryOtp,
  attachDeliveryOtp,
  verifyProofOfDelivery
} = require('../helpers/proofOfDelivery')
const {
  computeEtaReceiptUuid,
  buildEtaReceiptPayload,
  validateEtaReceiptPayload,
  createEtaClient
} = require('../helpers/etaReceipt')
const { settleDeliveredOrder } = require('../helpers/orderState')

const makeMockRes = () => {
  const res = {
    statusCode: 200,
    body: null,
    redirectUrl: null,
    status(code) {
      this.statusCode = code
      return this
    },
    json(payload) {
      this.body = payload
      return this
    },
    redirect(codeOrUrl, maybeUrl) {
      if (maybeUrl) {
        this.statusCode = codeOrUrl
        this.redirectUrl = maybeUrl
      } else {
        this.redirectUrl = codeOrUrl
      }
      return this
    }
  }
  return res
}

test('paymobClient: computes and verifies SHA-512 HMAC for nested webhooks and flat callbacks', () => {
  const secret = 'test_paymob_hmac_secret_123'
  const txObj = {
    amount_cents: 25050,
    created_at: '2026-12-10T10:00:00',
    currency: 'EGP',
    error_occured: false,
    has_parent_transaction: false,
    id: 998877,
    integration_id: 4455,
    is_3d_secure: true,
    is_auth: false,
    is_capture: false,
    is_refunded: false,
    is_standalone_payment: true,
    is_voided: false,
    order: { id: 123456, merchant_order_id: 'BTB-401' },
    owner: 77,
    pending: false,
    source_data: { pan: '2346', sub_type: 'MasterCard', type: 'card' },
    success: true
  }

  const sig = computePaymobHmac(txObj, secret)
  assert.equal(sig.length, 128)
  assert.equal(verifyPaymobHmac(txObj, sig, secret), true)
  assert.equal(verifyPaymobHmac({ ...txObj, amount_cents: 100 }, sig, secret), false)
  assert.equal(verifyPaymobHmac(txObj, 'deadbeef', secret), false)
  assert.equal(verifyPaymobHmac(txObj, sig, ''), false)

  const flatQuery = {
    amount_cents: '25050',
    created_at: '2026-12-10T10:00:00',
    currency: 'EGP',
    error_occured: 'false',
    has_parent_transaction: 'false',
    id: '998877',
    integration_id: '4455',
    is_3d_secure: 'true',
    is_auth: 'false',
    is_capture: 'false',
    is_refunded: 'false',
    is_standalone_payment: 'true',
    is_voided: 'false',
    order: '123456',
    owner: '77',
    pending: 'false',
    'source_data.pan': '2346',
    'source_data.sub_type': 'MasterCard',
    'source_data.type': 'card',
    success: 'true'
  }
  assert.equal(verifyPaymobHmac(flatQuery, sig, secret), true)
})

test('paymobClient: buildPaymobIntentionPayload converts EGP to piasters and createIntention/refund work', async() => {
  const payload = buildPaymobIntentionPayload({
    order: {
      orderId: 'BTB-402',
      orderAmount: 342.75,
      currency: 'EGP',
      deliveryAddress: { deliveryAddress: 'Mokattam, Cairo' }
    },
    user: { name: 'Nour Hassan', email: 'nour@example.com', phone: '+201000000000' },
    integrationIds: [4455, 4456],
    notificationUrl: 'https://foodapp-api.alaaeallam.com/paymob/webhook',
    redirectionUrl: 'https://foodapp-api.alaaeallam.com/paymob/callback'
  })

  assert.equal(payload.amount, 34275)
  assert.equal(payload.items[0].amount, 34275)
  assert.deepEqual(payload.payment_methods, [4455, 4456])
  assert.equal(payload.billing_data.first_name, 'Nour')
  assert.equal(payload.billing_data.last_name, 'Hassan')

  const calls = []
  const client = createPaymobClient({
    baseUrl: 'https://accept.paymob.com',
    secretKey: 'egy_sk_test',
    publicKey: 'egy_pk_test',
    httpClient: {
      post: async(url, body, opts) => {
        calls.push({ url, body, opts })
        if (url.endsWith('/v1/intention/')) {
          return { data: { id: 'int_1', client_secret: 'cs_1' } }
        }
        return { data: { id: 'ref_1', is_refunded: true } }
      }
    }
  })

  const intention = await client.createIntention(payload)
  assert.equal(intention.id, 'int_1')
  assert.ok(intention.checkoutUrl.includes('publicKey=egy_pk_test'))
  assert.ok(intention.checkoutUrl.includes('clientSecret=cs_1'))

  const refund = await client.refundTransaction({ transactionId: '998877', amountCents: 34275 })
  assert.equal(refund.is_refunded, true)
  assert.equal(calls.length, 2)
})

test('paymob routes: rejects bad HMAC, completes payment once, and processes refund webhooks', async() => {
  const hmacSecret = 'wh_secret_abc'
  const txObj = {
    amount_cents: 15000,
    created_at: '2026-12-10T11:00:00',
    currency: 'EGP',
    error_occured: false,
    has_parent_transaction: false,
    id: 55501,
    integration_id: 111,
    is_3d_secure: true,
    is_auth: false,
    is_capture: false,
    is_refunded: false,
    is_standalone_payment: true,
    is_voided: false,
    order: { id: 888, merchant_order_id: 'BTB-403' },
    owner: 1,
    pending: false,
    source_data: { pan: '1111', sub_type: 'Visa', type: 'card' },
    success: true
  }

  let savedPaymob = false
  const paymobDoc = {
    orderId: 'BTB-403',
    orderAmount: 150,
    restaurant: 'rest-1',
    user: 'user-1',
    deliveryAddress: { deliveryAddress: 'Cairo', label: 'Home' },
    save: async() => {
      savedPaymob = true
    }
  }
  const orderDoc = {
    _id: 'ord-403',
    orderId: 'BTB-403',
    orderAmount: 150,
    paymentStatus: 'PAID',
    paymentGateway: { transactionId: '55501' },
    save: async() => {}
  }

  const emitted = []
  const audits = []
  let completedCalls = 0

  const webhookHandler = createHandleWebhook({
    hmacSecret,
    notify: false,
    PaymobModel: { findOne: async() => paymobDoc },
    OrderModel: { findOne: async() => orderDoc },
    handleCompletedPaymobPayment: async() => {
      completedCalls += 1
      return orderDoc
    },
    recordIntegrationEvent: async evt => emitted.push(evt),
    recordAuditLog: async entry => audits.push(entry)
  })

  const badRes = makeMockRes()
  await webhookHandler({ query: { hmac: 'bad' }, headers: {}, body: { obj: txObj } }, badRes)
  assert.equal(badRes.statusCode, 401)
  assert.equal(completedCalls, 0)

  const okSig = computePaymobHmac(txObj, hmacSecret)
  const okRes = makeMockRes()
  await webhookHandler({ query: { hmac: okSig }, headers: {}, body: { obj: txObj } }, okRes)
  assert.equal(okRes.statusCode, 200)
  assert.equal(okRes.body.paid, true)
  assert.equal(completedCalls, 1)

  const refundObj = { ...txObj, is_refunded: true }
  const refundSig = computePaymobHmac(refundObj, hmacSecret)
  const refundRes = makeMockRes()
  await webhookHandler({ query: { hmac: refundSig }, headers: {}, body: { obj: refundObj } }, refundRes)
  assert.equal(refundRes.body.refunded, true)
  assert.equal(orderDoc.paymentStatus, 'REFUNDED')
  assert.equal(emitted.length, 1)
  assert.equal(emitted[0].eventType, 'REFUND_ISSUED')
  assert.equal(audits.length, 1)

  const intentionHandler = createHandleCreateIntention({
    PaymobModel: { findOne: async() => paymobDoc },
    UserModel: { findById: async() => ({ name: 'Ali' }) },
    paymobClient: {
      createIntention: async() => ({ id: 'int_9', client_secret: 'cs_9', checkoutUrl: 'https://accept.paymob.com/x' })
    }
  })
  const intRes = makeMockRes()
  await intentionHandler({ method: 'POST', body: { orderId: 'BTB-403' }, headers: { host: 'api.local' } }, intRes)
  assert.equal(intRes.statusCode, 200)
  assert.equal(intRes.body.intentionId, 'int_9')
  assert.equal(savedPaymob, true)
})

test('codLedger: records COD collection idempotently, enforces handover limits, and updates Rider balance', async() => {
  const entries = []
  const keys = new Set()
  const riderState = { _id: 'rider-1', name: 'Karim', phone: '+201000000001', codCashInHand: 0, codCashLimit: 500 }

  const CodLedgerModel = {
    create: async doc => {
      if (keys.has(doc.idempotencyKey)) {
        const err = new Error('dup')
        err.code = 11000
        throw err
      }
      keys.add(doc.idempotencyKey)
      const saved = { _id: `cl-${entries.length + 1}`, ...doc }
      entries.push(saved)
      return saved
    },
    find: async() => entries.slice().reverse()
  }

  const RiderModel = {
    findById: async id => (id === 'rider-1' ? { ...riderState } : null),
    findOneAndUpdate: async(filter, update) => {
      if (update?.$inc?.codCashInHand) {
        riderState.codCashInHand += update.$inc.codCashInHand
      }
      return { ...riderState }
    }
  }

  const nonCod = await recordCodCollection({
    order: { _id: 'o0', paymentMethod: 'PAYMOB', rider: 'rider-1', orderAmount: 200 },
    CodLedgerModel,
    RiderModel
  })
  assert.equal(nonCod.skipped, true)
  assert.equal(riderState.codCashInHand, 0)

  const codOrder = { _id: 'o1', orderId: 'BTB-501', paymentMethod: 'COD', rider: 'rider-1', orderAmount: 350 }
  const first = await recordCodCollection({ order: codOrder, CodLedgerModel, RiderModel })
  const dup = await recordCodCollection({ order: codOrder, CodLedgerModel, RiderModel })
  assert.equal(first.recorded, true)
  assert.equal(dup.alreadyRecorded, true)
  assert.equal(riderState.codCashInHand, 350)

  await assert.rejects(
    () => recordCodHandover({
      riderId: 'rider-1',
      amount: 500,
      CodLedgerModel,
      RiderModel
    }),
    /exceeds rider COD cash in hand/
  )

  const emitted = []
  const handover = await recordCodHandover({
    riderId: 'rider-1',
    amount: 200,
    reference: 'DEP-001',
    actor: { actorType: 'ADMIN', actorId: 'admin-1' },
    CodLedgerModel,
    RiderModel,
    recordEvent: async evt => emitted.push(evt)
  })
  assert.equal(handover.alreadyRecorded, false)
  assert.equal(riderState.codCashInHand, 150)
  assert.equal(emitted.length, 1)
  assert.equal(emitted[0].eventType, 'COD_HANDOVER')

  const summary = await getRiderCodSummary({ riderId: 'rider-1', CodLedgerModel, RiderModel })
  assert.equal(summary.rider.codCashInHand, 150)
  assert.equal(summary.totals.totalCollected, 350)
  assert.equal(summary.totals.totalHandedOver, 200)
  assert.equal(summary.totals.ledgerBalance, 150)
})

test('settleDeliveredOrder: wires COD ledger collection when CodLedgerModel is provided', async() => {
  let cashInHand = 0
  const created = []
  const result = await settleDeliveredOrder({
    order: {
      _id: 'o-settle-1',
      orderId: 'BTB-502',
      restaurant: 'r1',
      rider: 'rid1',
      paymentMethod: 'COD',
      orderAmount: 220,
      netItemsSubtotal: 180,
      deliveryCharges: 20,
      taxationAmount: 10,
      tipping: 10,
      commissionRate: 15
    },
    EarningModel: { create: async d => d },
    RestaurantModel: { findById: async() => ({ commissionRate: 15 }), findOneAndUpdate: async() => ({}) },
    RiderModel: {
      findOneAndUpdate: async(_f, u) => {
        if (u?.$inc?.codCashInHand) cashInHand += u.$inc.codCashInHand
        return {}
      }
    },
    TransactionModel: { create: async d => d },
    CodLedgerModel: {
      create: async d => {
        created.push(d)
        return d
      }
    },
    recordEvent: async() => ({ created: true })
  })

  assert.equal(result.alreadySettled, false)
  assert.equal(created.length, 1)
  assert.equal(cashInHand, 220)
})

test('proofOfDelivery: generates 4-digit OTP, enforces when required, and stays backwards-compatible by default', () => {
  const otp = generateDeliveryOtp()
  assert.match(otp, /^\d{4}$/)

  const order = { orderId: 'BTB-601', isPickedUp: false, orderSource: 'CUSTOMER' }
  const attached = attachDeliveryOtp(order, { required: false })
  assert.match(attached.otpCode, /^\d{4}$/)
  assert.equal(attached.otpRequired, false)

  // Backwards-compatible when POD_OTP_REQUIRED is false
  const okWithoutOtp = verifyProofOfDelivery(order, {
    actorId: 'rider-1',
    photoUrl: 'https://res.cloudinary.com/example/pod.jpg',
    forceRequired: false
  })
  assert.ok(okWithoutOtp.verifiedAt instanceof Date)
  assert.equal(okWithoutOtp.photoUrl, 'https://res.cloudinary.com/example/pod.jpg')

  // Strict OTP enforcement fails on wrong code and passes on match
  assert.throws(
    () => verifyProofOfDelivery(order, { otpCode: '0000', forceRequired: true }),
    /Invalid or missing delivery OTP/
  )
  const verified = verifyProofOfDelivery(order, {
    otpCode: attached.otpCode,
    actorId: 'rider-1',
    forceRequired: true
  })
  assert.equal(verified.verifiedBy, 'rider-1')

  // POS and self-pickup orders are exempt even when forceRequired is true
  const posOrder = { orderId: 'BTB-602', orderSource: 'POS', isPickedUp: false }
  assert.equal(attachDeliveryOtp(posOrder, { required: true }), null)
  const posVerified = verifyProofOfDelivery(posOrder, { forceRequired: true })
  assert.ok(posVerified.verifiedAt instanceof Date)
})

test('etaReceipt: builds canonical v1.2 e-receipt with deterministic SHA-256 UUID and validates seller RIN', async() => {
  const order = {
    _id: 'ord-701',
    orderId: 'BTB-701',
    paymentMethod: 'PAYMOB',
    currency: 'EGP',
    taxRate: 14,
    taxationAmount: 28,
    discountAmount: 10,
    deliveryCharges: 20,
    tipping: 15,
    orderAmount: 253,
    customerName: 'Nour Hassan',
    customerPhone: '+201000000000',
    items: [
      {
        food: 'f1',
        title: 'Chicken Dynamite',
        quantity: 2,
        variation: { price: 100 },
        addons: [{ options: [{ price: 10 }] }]
      }
    ]
  }

  const noRin = buildEtaReceiptPayload({
    order,
    sellerConfig: { rin: '', companyTradeName: 'BTB', branchCode: '0', activityCode: '5610' }
  })
  assert.equal(validateEtaReceiptPayload(noRin).ok, false)

  const receipt = buildEtaReceiptPayload({
    order,
    restaurant: { name: 'BTB Mokattam', address: 'Mokattam Street' },
    sellerConfig: { rin: '123456789', companyTradeName: 'BTB', branchCode: '0', activityCode: '5610' }
  })
  assert.equal(validateEtaReceiptPayload(receipt).ok, true)
  assert.equal(receipt.paymentMethod, 'V')
  assert.equal(receipt.header.uuid.length, 64)
  assert.equal(receipt.header.uuid, computeEtaReceiptUuid(receipt))
  assert.equal(receipt.totalSales, 255)
  assert.equal(receipt.netAmount, 245)

  const requests = []
  const etaClient = createEtaClient({
    env: 'preprod',
    clientId: 'cid',
    clientSecret: 'csec',
    httpClient: {
      post: async(url, data, opts) => {
        requests.push({ url, data, opts })
        if (url.includes('/connect/token')) {
          return { data: { access_token: 'eta-token-123' } }
        }
        return { data: { submissionUuid: 'sub-1', acceptedDocuments: [{ uuid: receipt.header.uuid }] } }
      }
    }
  })

  const subRes = await etaClient.submitReceipts([receipt])
  assert.equal(subRes.submissionUuid, 'sub-1')
  assert.equal(requests.length, 2)
  assert.ok(requests[0].url.includes('id.preprod.eta.gov.eg'))
  assert.ok(requests[1].url.includes('api.preprod.invoicing.eta.gov.eg'))
})
