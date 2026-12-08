const axios = require('axios')
const config = require('../config')
const { roundMoney } = require('./orderPricing')

const toPostingDate = dateVal => {
  const d = dateVal ? new Date(dateVal) : new Date()
  if (Number.isNaN(d.getTime())) {
    return new Date().toISOString().slice(0, 10)
  }
  return d.toISOString().slice(0, 10)
}

const mergeErpConfig = (erpConfig = {}) => ({
  company: erpConfig.company || config.ERPNEXT_COMPANY || 'Noodle',
  accounts: {
    ...config.ERPNEXT_ACCOUNTS,
    ...(erpConfig.accounts || {})
  }
})

const buildDeliveredOrderJournalEntry = (event, erpConfig = {}) => {
  const { company, accounts } = mergeErpConfig(erpConfig)
  const payload = event.payload || {}
  const clearingAccount =
    payload.paymentMethod === 'COD' ? accounts.codClearing : accounts.cardClearing
  const partyName = payload.restaurantName || payload.restaurantId

  const creditRows = []
  const storeAmount = roundMoney(payload.storeEarnings?.totalEarnings || 0)
  if (storeAmount > 0) {
    creditRows.push({
      account: accounts.restaurantPayable,
      party_type: 'Supplier',
      party: partyName,
      credit_in_account_currency: storeAmount,
      debit_in_account_currency: 0
    })
  }

  const commissionAmount = roundMoney(
    payload.platformEarnings?.marketplaceCommission || 0
  )
  if (commissionAmount > 0) {
    creditRows.push({
      account: accounts.commissionIncome,
      credit_in_account_currency: commissionAmount,
      debit_in_account_currency: 0
    })
  }

  const deliveryAmount = roundMoney(
    payload.platformEarnings?.deliveryCommission || 0
  )
  if (deliveryAmount > 0) {
    creditRows.push({
      account: accounts.deliveryIncome,
      credit_in_account_currency: deliveryAmount,
      debit_in_account_currency: 0
    })
  }

  const taxAmount = roundMoney(payload.platformEarnings?.tax || 0)
  if (taxAmount > 0) {
    creditRows.push({
      account: accounts.vatPayable,
      credit_in_account_currency: taxAmount,
      debit_in_account_currency: 0
    })
  }

  const tipAmount = roundMoney(payload.riderEarnings?.tip || 0)
  if (tipAmount > 0) {
    creditRows.push({
      account: accounts.tipsPayable,
      credit_in_account_currency: tipAmount,
      debit_in_account_currency: 0
    })
  }

  const totalCredits = roundMoney(
    creditRows.reduce((sum, row) => sum + row.credit_in_account_currency, 0)
  )
  let totalDebits = roundMoney(payload.orderAmount || 0)
  const diff = roundMoney(Math.abs(totalDebits - totalCredits))

  if (diff > 0.01) {
    throw new Error(
      `Unbalanced Journal Entry: debit=${totalDebits}, credit=${totalCredits}`
    )
  }
  if (diff > 0 && diff <= 0.01) {
    totalDebits = totalCredits
  }

  const journalAccounts = [
    {
      account: clearingAccount,
      debit_in_account_currency: totalDebits,
      credit_in_account_currency: 0
    },
    ...creditRows
  ]

  return {
    doctype: 'Journal Entry',
    voucher_type: 'Journal Entry',
    company,
    posting_date: toPostingDate(payload.deliveredAt),
    custom_noodle_ref: event.idempotencyKey,
    user_remark: `Noodle Order ${payload.orderId} (${payload.paymentMethod || 'COD'})`,
    docstatus: 1,
    accounts: journalAccounts
  }
}

const buildPayoutPaymentEntry = (event, erpConfig = {}) => {
  const { company, accounts } = mergeErpConfig(erpConfig)
  const payload = event.payload || {}
  const isStore = payload.userType === 'STORE'
  const amount = roundMoney(payload.amount || 0)
  const postingDate = toPostingDate(payload.transferredAt)

  return {
    doctype: 'Payment Entry',
    payment_type: 'Pay',
    company,
    posting_date: postingDate,
    party_type: isStore ? 'Supplier' : 'Employee',
    party: payload.partyName || payload.partyId,
    paid_from: accounts.bank,
    paid_to: isStore ? accounts.restaurantPayable : accounts.tipsPayable,
    paid_amount: amount,
    received_amount: amount,
    reference_no: payload.requestId,
    reference_date: postingDate,
    custom_noodle_ref: event.idempotencyKey,
    docstatus: 1
  }
}

const createErpClient = ({
  url = config.ERPNEXT_URL,
  apiKey = config.ERPNEXT_API_KEY,
  apiSecret = config.ERPNEXT_API_SECRET,
  company = config.ERPNEXT_COMPANY,
  accounts = config.ERPNEXT_ACCOUNTS,
  httpClient = axios
} = {}) => {
  const baseUrl = String(url || '').replace(/\/+$/, '')
  const headers = {
    Authorization: `token ${apiKey}:${apiSecret}`,
    'Content-Type': 'application/json'
  }
  const erpConfig = { company, accounts }

  const findByNoodleRef = async(doctype, noodleRef) => {
    if (!baseUrl) {
      throw new Error('ERPNEXT_URL is not configured')
    }
    const res = await httpClient.get(
      `${baseUrl}/api/resource/${encodeURIComponent(doctype)}`,
      {
        headers,
        params: {
          filters: JSON.stringify([['custom_noodle_ref', '=', noodleRef]]),
          fields: JSON.stringify(['name', 'docstatus']),
          limit_page_length: 1
        }
      }
    )
    return res?.data?.data?.[0] || null
  }

  const createDoc = async(doctype, body) => {
    if (!baseUrl) {
      throw new Error('ERPNEXT_URL is not configured')
    }
    const res = await httpClient.post(
      `${baseUrl}/api/resource/${encodeURIComponent(doctype)}`,
      body,
      { headers }
    )
    return res?.data?.data
  }

  const syncEvent = async event => {
    let doctype
    let doc
    if (event.eventType === 'ORDER_DELIVERED') {
      doctype = 'Journal Entry'
      doc = buildDeliveredOrderJournalEntry(event, erpConfig)
    } else if (event.eventType === 'PAYOUT_TRANSFERRED') {
      doctype = 'Payment Entry'
      doc = buildPayoutPaymentEntry(event, erpConfig)
    } else {
      throw new Error(`Unsupported ERPNext eventType: ${event.eventType}`)
    }

    const existing = await findByNoodleRef(doctype, event.idempotencyKey)
    if (existing) {
      return {
        externalDocType: doctype,
        externalDocName: existing.name,
        alreadyExisted: true
      }
    }

    const created = await createDoc(doctype, doc)
    return {
      externalDocType: doctype,
      externalDocName: created?.name || null,
      alreadyExisted: false
    }
  }

  const listResource = async(
    doctype,
    { filters = [], fields = ['name'], limit = 100 } = {}
  ) => {
    if (!baseUrl) {
      throw new Error('ERPNEXT_URL is not configured')
    }
    const res = await httpClient.get(
      `${baseUrl}/api/resource/${encodeURIComponent(doctype)}`,
      {
        headers,
        params: {
          filters: JSON.stringify(filters),
          fields: JSON.stringify(fields),
          limit_page_length: limit
        }
      }
    )
    return res?.data?.data || []
  }

  const listJournalEntriesByDate = async postingDate => {
    return listResource('Journal Entry', {
      filters: [
        ['posting_date', '=', postingDate],
        ['docstatus', '=', 1],
        ['custom_noodle_ref', 'like', 'order_delivered:%']
      ],
      fields: ['name', 'custom_noodle_ref', 'total_debit', 'posting_date'],
      limit: 500
    })
  }

  return {
    findByNoodleRef,
    createDoc,
    listResource,
    listJournalEntriesByDate,
    syncEvent
  }
}

module.exports = {
  buildDeliveredOrderJournalEntry,
  buildPayoutPaymentEntry,
  createErpClient
}
