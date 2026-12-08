const test = require('node:test')
const assert = require('node:assert/strict')

process.env.NODE_ENV = 'development'
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-phase3-secret'
process.env.SUPPORT_API_TOKEN = 'test-support-token'
process.env.ERPNEXT_SYNC_ENABLED = 'false'
process.env.SUPPORT_WATCHERS_ENABLED = 'false'
process.env.ERPNEXT_URL = ''

const mergePath = require.resolve('../graphql/resolvers/merge')
require.cache[mergePath] = {
  id: mergePath,
  filename: mergePath,
  loaded: true,
  exports: {
    transformOrder: async o => o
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
  REQUIRED_CUSTOM_FIELD_DOCTYPES,
  ensureCustomFields,
  verifyRequiredAccounts,
  syncRestaurantsToSuppliers,
  syncRidersToEmployees
} = require('../helpers/erpProvisioner')
const {
  getDateWindow,
  backfillMissingDeliveredEvents,
  reconcileDate
} = require('../helpers/erpReconciliation')
const config = require('../config')
const supportRouter = require('../routes/support')
const Order = require('../models/order')
const IntegrationEvent = require('../models/integrationEvent')
const ReconciliationReport = require('../models/reconciliationReport')

test('erpProvisioner: ensureCustomFields creates only missing fields and verifyRequiredAccounts handles suffix', async() => {
  const createdFields = []
  const fakeErpClient = {
    listResource: async doctype => {
      if (doctype === 'Custom Field') {
        return [{ dt: 'Journal Entry' }, { dt: 'Payment Entry' }]
      }
      if (doctype === 'Account') {
        return [
          { name: 'COD Cash Clearing - NDL', account_name: 'COD Cash Clearing' },
          { name: 'Creditors - NDL', account_name: 'Creditors' },
          { name: 'VAT Payable - NDL', account_name: 'VAT Payable' }
        ]
      }
      return []
    },
    createDoc: async(doctype, body) => {
      createdFields.push({ doctype, body })
      return { name: `${body.dt}-custom_noodle_ref` }
    }
  }

  const cfRes = await ensureCustomFields(fakeErpClient)
  assert.deepEqual(cfRes.skipped, ['Journal Entry', 'Payment Entry'])
  assert.deepEqual(cfRes.created, ['Sales Invoice', 'Supplier', 'Employee'])
  assert.equal(createdFields.length, 3)
  assert.equal(REQUIRED_CUSTOM_FIELD_DOCTYPES.length, 5)

  const accRes = await verifyRequiredAccounts(fakeErpClient, {
    company: 'Noodle',
    accounts: {
      codClearing: 'COD Cash Clearing',
      restaurantPayable: 'Creditors',
      vatPayable: 'VAT Payable',
      commissionIncome: 'Marketplace Commission Income'
    }
  })
  assert.equal(accRes.ok, false)
  assert.equal(accRes.matched.length, 3)
  assert.equal(accRes.missing.length, 1)
  assert.equal(accRes.missing[0].key, 'commissionIncome')
  assert.equal(accRes.missing[0].recommendedType, 'Income Account')
})

test('erpProvisioner: syncRestaurantsToSuppliers and syncRidersToEmployees are idempotent', async() => {
  const createdDocs = []
  const fakeErpClient = {
    findByNoodleRef: async(doctype, ref) => {
      if (ref === 'restaurant:r1' || ref === 'rider:d1') {
        return { name: `EXISTING-${ref}` }
      }
      return null
    },
    createDoc: async(doctype, body) => {
      createdDocs.push({ doctype, body })
      return { name: `NEW-${body.custom_noodle_ref}` }
    }
  }

  const supRes = await syncRestaurantsToSuppliers({
    erpClient: fakeErpClient,
    RestaurantModel: {
      find: async() => [
        { _id: 'r1', name: 'Already Synced' },
        { _id: 'r2', name: 'New Grill' }
      ]
    }
  })
  assert.deepEqual(supRes.skipped, ['restaurant:r1'])
  assert.deepEqual(supRes.created, ['restaurant:r2'])

  const empRes = await syncRidersToEmployees({
    erpClient: fakeErpClient,
    RiderModel: {
      find: async() => [
        { _id: 'd1', name: 'Existing Rider' },
        { _id: 'd2', username: 'tariq_rider' }
      ]
    },
    company: 'Noodle'
  })
  assert.deepEqual(empRes.skipped, ['rider:d1'])
  assert.deepEqual(empRes.created, ['rider:d2'])
  assert.equal(createdDocs.length, 2)
  assert.equal(createdDocs[0].doctype, 'Supplier')
  assert.equal(createdDocs[1].doctype, 'Employee')
  assert.equal(createdDocs[1].body.first_name, 'tariq_rider')
})

test('erpReconciliation: reconcileDate reports MATCHED on clean day and MISMATCH with alert on discrepancies', async() => {
  assert.throws(() => getDateWindow('2026-02-31'), /Invalid calendar date/)
  assert.throws(() => getDateWindow('bad-date'), /Invalid date format/)

  const persisted = []
  const alerts = []
  const fakeReportModel = {
    findOneAndUpdate: async(filter, update) => {
      persisted.push(update.$set)
      return update.$set
    }
  }

  // 1. Clean MATCHED day
  const cleanOrders = [
    { _id: 'o1', orderId: 'BTB-1', paymentMethod: 'COD', orderAmount: 150 },
    { _id: 'o2', orderId: 'BTB-2', paymentMethod: 'STRIPE', orderAmount: 220 }
  ]
  const cleanEvents = [
    { idempotencyKey: 'order_delivered:o1', status: 'SYNCED' },
    { idempotencyKey: 'order_delivered:o2', status: 'SYNCED' }
  ]
  const cleanErpClient = {
    listJournalEntriesByDate: async() => [
      { name: 'JV-1', custom_noodle_ref: 'order_delivered:o1', total_debit: 150 },
      { name: 'JV-2', custom_noodle_ref: 'order_delivered:o2', total_debit: 220 }
    ]
  }

  const matched = await reconcileDate({
    dateStr: '2026-12-07',
    OrderModel: { find: async() => cleanOrders },
    IntegrationEventModel: { find: async() => cleanEvents },
    ReconciliationReportModel: fakeReportModel,
    erpClient: cleanErpClient,
    notify: async a => alerts.push(a)
  })
  assert.equal(matched.status, 'MATCHED')
  assert.equal(matched.noodleSummary.deliveredCount, 2)
  assert.equal(matched.noodleSummary.totalAmount, 370)
  assert.equal(matched.erpSummary.checkedLive, true)
  assert.equal(matched.erpSummary.totalDebits, 370)
  assert.equal(matched.discrepancies.length, 0)
  assert.equal(alerts.length, 0)

  // 2. MISMATCH day: missing outbox, unsynced, missing in ERPNext, amount mismatch
  const badOrders = [
    { _id: 'o10', orderId: 'BTB-10', paymentMethod: 'COD', orderAmount: 100 },
    { _id: 'o11', orderId: 'BTB-11', paymentMethod: 'COD', orderAmount: 200 },
    { _id: 'o12', orderId: 'BTB-12', paymentMethod: 'STRIPE', orderAmount: 300 }
  ]
  const badEvents = [
    { idempotencyKey: 'order_delivered:o11', status: 'FAILED' },
    { idempotencyKey: 'order_delivered:o12', status: 'SYNCED' }
  ]
  const badErpClient = {
    listJournalEntriesByDate: async() => [
      { name: 'JV-12', custom_noodle_ref: 'order_delivered:o12', total_debit: 280 }
    ]
  }

  const mismatched = await reconcileDate({
    dateStr: '2026-12-07',
    OrderModel: { find: async() => badOrders },
    IntegrationEventModel: { find: async() => badEvents },
    ReconciliationReportModel: fakeReportModel,
    erpClient: badErpClient,
    notify: async a => alerts.push(a)
  })
  assert.equal(mismatched.status, 'MISMATCH')
  assert.equal(mismatched.noodleSummary.failedEventCount, 1)
  const codes = mismatched.discrepancies.map(d => d.code)
  assert.ok(codes.includes('MISSING_OUTBOX_EVENT'))
  assert.ok(codes.includes('UNSYNCED_EVENT'))
  assert.ok(codes.includes('MISSING_IN_ERPNEXT'))
  assert.ok(codes.includes('AMOUNT_MISMATCH'))
  assert.equal(alerts.length, 1)
  assert.equal(alerts[0].type, 'ERP_RECONCILIATION_MISMATCH')
  assert.equal(persisted.length, 2)
})

test('erpReconciliation: backfillMissingDeliveredEvents creates only missing outbox rows', async() => {
  const seenKeys = new Set(['order_delivered:o1'])
  const createdEvents = []
  const res = await backfillMissingDeliveredEvents({
    dateStr: '2026-12-07',
    OrderModel: {
      find: async() => [
        {
          _id: 'o1',
          orderId: 'BTB-1',
          restaurant: 'r1',
          paymentMethod: 'COD',
          orderAmount: 100,
          netItemsSubtotal: 80,
          itemsSubtotal: 80,
          deliveryCharges: 20,
          taxationAmount: 0,
          tipping: 0,
          commissionRate: 20
        },
        {
          _id: 'o2',
          orderId: 'BTB-2',
          restaurant: 'r1',
          paymentMethod: 'COD',
          orderAmount: 150,
          netItemsSubtotal: 130,
          itemsSubtotal: 130,
          deliveryCharges: 20,
          taxationAmount: 0,
          tipping: 0,
          commissionRate: 20
        }
      ]
    },
    RestaurantModel: { find: async() => [{ _id: 'r1', name: 'Rest 1', commissionRate: 20 }] },
    recordEvent: async evt => {
      if (seenKeys.has(evt.idempotencyKey)) return { created: false }
      seenKeys.add(evt.idempotencyKey)
      createdEvents.push(evt)
      return { created: true, event: evt }
    }
  })

  assert.equal(res.scanned, 2)
  assert.equal(res.backfilled, 1)
  assert.equal(createdEvents[0].idempotencyKey, 'order_delivered:o2')
})

test('support routes: ERP reconciliation & check-setup handlers', async t => {
  const origOrderFind = Order.find
  const origEventFind = IntegrationEvent.find
  const origReportFind = ReconciliationReport.find
  const origReportUpsert = ReconciliationReport.findOneAndUpdate
  const origErpUrl = config.ERPNEXT_URL
  config.ERPNEXT_URL = ''

  t.after(() => {
    Order.find = origOrderFind
    IntegrationEvent.find = origEventFind
    ReconciliationReport.find = origReportFind
    ReconciliationReport.findOneAndUpdate = origReportUpsert
    config.ERPNEXT_URL = origErpUrl
  })

  const makeRes = () => ({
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
  })

  // 1. Bad date -> 400
  const badRes = makeRes()
  await supportRouter.handlers.handleRunReconciliation(
    { body: { date: '2026-99-99' } },
    badRes
  )
  assert.equal(badRes.statusCode, 400)

  // 2. Clean run -> 200
  Order.find = async() => []
  IntegrationEvent.find = async() => []
  ReconciliationReport.findOneAndUpdate = async(f, u) => u.$set
  const okRes = makeRes()
  await supportRouter.handlers.handleRunReconciliation(
    { body: { date: '2026-12-07' } },
    okRes
  )
  assert.equal(okRes.statusCode, 200)
  assert.equal(okRes.body.ok, true)
  assert.equal(okRes.body.report.status, 'MATCHED')

  // 3. List reconciliation reports
  ReconciliationReport.find = () => ({
    sort() { return this },
    limit() { return Promise.resolve([{ date: '2026-12-07', status: 'MATCHED' }]) }
  })
  const listRes = makeRes()
  await supportRouter.handlers.handleListReconciliationReports(
    { query: { limit: '7' } },
    listRes
  )
  assert.equal(listRes.statusCode, 200)
  assert.equal(listRes.body.reports.length, 1)

  // 4. check-setup when ERPNEXT_URL is empty -> 503
  const checkRes = makeRes()
  await supportRouter.handlers.handleCheckErpSetup({}, checkRes)
  assert.equal(checkRes.statusCode, 503)
})
