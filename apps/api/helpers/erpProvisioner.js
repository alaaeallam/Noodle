const config = require('../config')
const Restaurant = require('../models/restaurant')
const Rider = require('../models/rider')

const REQUIRED_CUSTOM_FIELD_DOCTYPES = [
  'Journal Entry',
  'Payment Entry',
  'Sales Invoice',
  'Supplier',
  'Employee'
]

const RECOMMENDED_ACCOUNT_TYPES = {
  codClearing: 'Cash',
  cardClearing: 'Bank',
  restaurantPayable: 'Payable',
  commissionIncome: 'Income Account',
  deliveryIncome: 'Income Account',
  vatPayable: 'Tax',
  tipsPayable: 'Payable',
  bank: 'Bank'
}

const checkCustomFields = async erpClient => {
  const rows = await erpClient.listResource('Custom Field', {
    filters: [
      ['fieldname', '=', 'custom_noodle_ref'],
      ['dt', 'in', REQUIRED_CUSTOM_FIELD_DOCTYPES]
    ],
    fields: ['name', 'dt', 'fieldname'],
    limit: 50
  })

  const existingSet = new Set(rows.map(r => r.dt))
  const existing = REQUIRED_CUSTOM_FIELD_DOCTYPES.filter(dt => existingSet.has(dt))
  const missing = REQUIRED_CUSTOM_FIELD_DOCTYPES.filter(dt => !existingSet.has(dt))
  return { existing, missing }
}

const ensureCustomFields = async erpClient => {
  const { existing, missing } = await checkCustomFields(erpClient)
  const created = []

  for (const dt of missing) {
    await erpClient.createDoc('Custom Field', {
      dt,
      fieldname: 'custom_noodle_ref',
      label: 'Noodle Reference',
      fieldtype: 'Data',
      unique: 1,
      read_only: 1,
      in_standard_filter: 1
    })
    created.push(dt)
  }

  return {
    created,
    skipped: existing
  }
}

const verifyRequiredAccounts = async(
  erpClient,
  {
    company = config.ERPNEXT_COMPANY,
    accounts = config.ERPNEXT_ACCOUNTS
  } = {}
) => {
  const erpAccounts = await erpClient.listResource('Account', {
    filters: [['company', '=', company]],
    fields: ['name', 'account_name', 'account_type', 'is_group'],
    limit: 500
  })

  const matched = []
  const missing = []

  for (const [key, configuredName] of Object.entries(accounts || {})) {
    const found = erpAccounts.find(
      acc => acc.name === configuredName || acc.account_name === configuredName
    )
    if (found) {
      matched.push({
        key,
        configuredName,
        erpAccountName: found.name
      })
    } else {
      missing.push({
        key,
        configuredName,
        recommendedType: RECOMMENDED_ACCOUNT_TYPES[key] || 'Asset/Liability'
      })
    }
  }

  return {
    ok: missing.length === 0,
    matched,
    missing
  }
}

const syncRestaurantsToSuppliers = async({
  erpClient,
  RestaurantModel = Restaurant
}) => {
  const restaurants = await RestaurantModel.find({ isActive: true })
  const created = []
  const skipped = []

  for (const r of restaurants) {
    const ref = `restaurant:${String(r._id)}`
    const existing = await erpClient.findByNoodleRef('Supplier', ref)
    if (existing) {
      skipped.push(ref)
      continue
    }
    await erpClient.createDoc('Supplier', {
      supplier_name: r.name || `Restaurant ${r._id}`,
      supplier_group: 'Services',
      custom_noodle_ref: ref
    })
    created.push(ref)
  }

  return { created, skipped }
}

const syncRidersToEmployees = async({
  erpClient,
  RiderModel = Rider,
  company = config.ERPNEXT_COMPANY
}) => {
  const riders = await RiderModel.find({ isActive: true })
  const created = []
  const skipped = []

  for (const rider of riders) {
    const ref = `rider:${String(rider._id)}`
    const existing = await erpClient.findByNoodleRef('Employee', ref)
    if (existing) {
      skipped.push(ref)
      continue
    }
    await erpClient.createDoc('Employee', {
      first_name: rider.name || rider.username || `Rider ${rider._id}`,
      status: 'Active',
      company,
      custom_noodle_ref: ref
    })
    created.push(ref)
  }

  return { created, skipped }
}

module.exports = {
  REQUIRED_CUSTOM_FIELD_DOCTYPES,
  RECOMMENDED_ACCOUNT_TYPES,
  checkCustomFields,
  ensureCustomFields,
  verifyRequiredAccounts,
  syncRestaurantsToSuppliers,
  syncRidersToEmployees
}
