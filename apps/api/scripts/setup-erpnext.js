const mongoose = require('mongoose')
const config = require('../config')
const { createErpClient } = require('../helpers/erpClient')
const {
  checkCustomFields,
  ensureCustomFields,
  verifyRequiredAccounts,
  syncRestaurantsToSuppliers,
  syncRidersToEmployees
} = require('../helpers/erpProvisioner')

async function main() {
  const args = new Set(process.argv.slice(2))
  const apply = args.has('--apply')
  const syncParties = args.has('--sync-parties')

  if (!config.ERPNEXT_URL || !config.ERPNEXT_API_KEY || !config.ERPNEXT_API_SECRET) {
    console.error(
      'Missing ERPNEXT_URL, ERPNEXT_API_KEY, or ERPNEXT_API_SECRET in environment.'
    )
    process.exit(1)
  }

  const erpClient = createErpClient()

  if (apply) {
    const cfRes = await ensureCustomFields(erpClient)
    console.log('[erp:setup] Custom fields:', JSON.stringify(cfRes))
  } else {
    const cfRes = await checkCustomFields(erpClient)
    console.log('[erp:setup] Custom fields check:', JSON.stringify(cfRes))
  }

  const accRes = await verifyRequiredAccounts(erpClient)
  console.log('[erp:setup] Accounts check:', JSON.stringify(accRes))

  if (apply && syncParties) {
    await mongoose.connect(config.CONNECTION_STRING, {
      useNewUrlParser: true,
      useUnifiedTopology: true
    })
    try {
      const suppliers = await syncRestaurantsToSuppliers({ erpClient })
      const employees = await syncRidersToEmployees({ erpClient })
      console.log('[erp:setup] Suppliers:', JSON.stringify(suppliers))
      console.log('[erp:setup] Employees:', JSON.stringify(employees))
    } finally {
      await mongoose.disconnect()
    }
  }

  if (!accRes.ok) {
    process.exitCode = 2
  }
}

main().catch(err => {
  console.error('[erp:setup] Failed:', err)
  process.exit(1)
})
