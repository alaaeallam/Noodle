const crypto = require('crypto')
const axios = require('axios')
const config = require('../config')

const round2 = n => +Number(n || 0).toFixed(2)

const ETA_BASE_URLS = {
  preprod: {
    idUrl: 'https://id.preprod.eta.gov.eg/connect/token',
    apiUrl: 'https://api.preprod.invoicing.eta.gov.eg'
  },
  prod: {
    idUrl: 'https://id.eta.gov.eg/connect/token',
    apiUrl: 'https://api.invoicing.eta.gov.eg'
  }
}

const serializeEtaValue = value => {
  if (value === null || value === undefined) return '""'
  if (typeof value !== 'object') {
    return `"${String(value)}"`
  }
  if (Array.isArray(value)) {
    return value.map(item => serializeEtaValue(item)).join('')
  }
  return Object.keys(value)
    .map(key => {
      const upperKey = `"${String(key).toUpperCase()}"`
      const val = value[key]
      if (Array.isArray(val)) {
        return (
          upperKey +
          val.map(el => `${upperKey}${serializeEtaValue(el)}`).join('')
        )
      }
      return upperKey + serializeEtaValue(val)
    })
    .join('')
}

const computeEtaReceiptUuid = receipt => {
  const clone = JSON.parse(JSON.stringify(receipt || {}))
  if (clone.header && typeof clone.header === 'object') {
    clone.header.uuid = ''
  }
  const canonical = serializeEtaValue(clone)
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex')
}

const buildEtaReceiptPayload = ({
  order,
  restaurant = null,
  sellerConfig = config.ETA_SELLER,
  receiptType = 'S'
}) => {
  if (!order) {
    throw new Error('Order is required to build ETA receipt')
  }
  const taxRatePct = round2(order.taxRate || 0)
  const vatRate = round2(taxRatePct / 100)
  const currency = order.currency || 'EGP'
  const issuedAt = new Date(
    order.deliveredAt || order.orderDate || Date.now()
  ).toISOString()

  const lineItems = (order.items || []).map((item, idx) => {
    const qty = Number(item.quantity || 1)
    const unitVarPrice = Number(item.variation?.price || 0)
    const addonSum = (item.addons || []).reduce((acc, addon) => {
      const opts = addon.options || []
      return acc + opts.reduce((s, o) => s + Number(o.price || 0), 0)
    }, 0)
    const unitPrice = round2(unitVarPrice + addonSum)
    const lineGross = round2(unitPrice * qty)
    return {
      internalCode: String(item.food || idx + 1),
      description: String(item.title || `Item ${idx + 1}`).slice(0, 120),
      itemType: 'EGS',
      itemCode: String(item.food || `EG-${sellerConfig.rin || '0'}-${idx + 1}`),
      unitType: 'EA',
      quantity: qty,
      unitPrice,
      netSale: lineGross,
      totalSale: lineGross,
      total: lineGross
    }
  })

  if (!order.isPickedUp && Number(order.deliveryCharges || 0) > 0) {
    const fee = round2(order.deliveryCharges)
    lineItems.push({
      internalCode: 'DELIVERY_FEE',
      description: 'Delivery Service Fee',
      itemType: 'EGS',
      itemCode: `EG-${sellerConfig.rin || '0'}-DELIVERY`,
      unitType: 'EA',
      quantity: 1,
      unitPrice: fee,
      netSale: fee,
      totalSale: fee,
      total: fee
    })
  }

  if (Number(order.tipping || 0) > 0) {
    const tip = round2(order.tipping)
    lineItems.push({
      internalCode: 'RIDER_TIP',
      description: 'Rider Gratuity',
      itemType: 'EGS',
      itemCode: `EG-${sellerConfig.rin || '0'}-TIP`,
      unitType: 'EA',
      quantity: 1,
      unitPrice: tip,
      netSale: tip,
      totalSale: tip,
      total: tip
    })
  }

  const totalSales = round2(lineItems.reduce((sum, i) => sum + i.totalSale, 0))
  const totalCommercialDiscount = round2(order.discountAmount || 0)
  const netAmount = round2(Math.max(0, totalSales - totalCommercialDiscount))
  const taxAmount = round2(order.taxationAmount || netAmount * vatRate)
  const totalAmount = round2(order.orderAmount || netAmount + taxAmount)

  const taxTotals =
    taxAmount > 0
      ? [{ taxType: 'T1', amount: taxAmount }]
      : []

  const paymentCode = order.paymentMethod === 'COD' ? 'C' : 'V'

  const receipt = {
    header: {
      dateTimeIssued: issuedAt,
      receiptNumber: String(order.orderId || order._id),
      uuid: '',
      previousUUID: '',
      currency,
      exchangeRate: currency === 'EGP' ? 0 : 1
    },
    documentType: {
      receiptType,
      typeVersion: '1.2'
    },
    seller: {
      rin: sellerConfig.rin || '',
      companyTradeName: restaurant?.name || sellerConfig.companyTradeName || 'BTB',
      branchCode: sellerConfig.branchCode || '0',
      branchAddress: {
        country: sellerConfig.country || 'EG',
        governate: sellerConfig.governate || 'Cairo',
        regionCity: sellerConfig.regionCity || 'Cairo',
        street: restaurant?.address || sellerConfig.street || 'Mokattam',
        buildingNumber: sellerConfig.buildingNumber || '1'
      },
      deviceSerialNumber: config.ETA_POS_SERIAL || 'NOODLE-POS-001',
      activityCode: sellerConfig.activityCode || '5610'
    },
    buyer: {
      type: 'P',
      id: '',
      name: order.customerName || 'Walk-in Customer',
      mobileNumber: order.customerPhone || ''
    },
    itemData: lineItems,
    totalSales,
    totalCommercialDiscount,
    netAmount,
    feesAmount: 0,
    totalAmount,
    taxTotals,
    paymentMethod: paymentCode
  }

  receipt.header.uuid = computeEtaReceiptUuid(receipt)
  return receipt
}

const validateEtaReceiptPayload = receipt => {
  const errors = []
  if (!receipt || typeof receipt !== 'object') {
    return { ok: false, errors: ['Receipt payload is required'] }
  }
  if (!receipt.seller?.rin) {
    errors.push('seller.rin (ETA tax registration number) is required')
  }
  if (!receipt.header?.dateTimeIssued) {
    errors.push('header.dateTimeIssued is required')
  }
  if (!/^[a-f0-9]{64}$/i.test(String(receipt.header?.uuid || ''))) {
    errors.push('header.uuid must be a 64-char SHA-256 hex digest')
  }
  if (!['S', 'R', 's', 'r'].includes(receipt.documentType?.receiptType)) {
    errors.push('documentType.receiptType must be S or R')
  }
  if (!Array.isArray(receipt.itemData) || receipt.itemData.length === 0) {
    errors.push('itemData must contain at least one line item')
  }
  if (!(Number(receipt.totalAmount) >= 0)) {
    errors.push('totalAmount must be non-negative')
  }
  return { ok: errors.length === 0, errors }
}

const createEtaClient = ({
  env = config.ETA_ENV,
  clientId = config.ETA_CLIENT_ID,
  clientSecret = config.ETA_CLIENT_SECRET,
  posSerial = config.ETA_POS_SERIAL,
  posOsVersion = config.ETA_POS_OS_VERSION,
  httpClient = axios
} = {}) => {
  const endpoints =
    env === 'prod' || env === 'production'
      ? ETA_BASE_URLS.prod
      : ETA_BASE_URLS.preprod

  const assertConfigured = () => {
    if (!clientId || !clientSecret) {
      throw new Error('ETA_CLIENT_ID and ETA_CLIENT_SECRET are required')
    }
  }

  const authenticate = async() => {
    assertConfigured()
    const body = new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: clientId,
      client_secret: clientSecret
    }).toString()
    const res = await httpClient.post(endpoints.idUrl, body, {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        posserial: posSerial,
        pososversion: posOsVersion
      },
      timeout: 15000
    })
    return res.data?.access_token
  }

  return {
    authenticate,
    submitReceipts: async receipts => {
      const token = await authenticate()
      const res = await httpClient.post(
        `${endpoints.apiUrl}/api/v1/receiptsubmissions`,
        { receipts },
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          timeout: 20000
        }
      )
      return res.data || {}
    }
  }
}

module.exports = {
  serializeEtaValue,
  computeEtaReceiptUuid,
  buildEtaReceiptPayload,
  validateEtaReceiptPayload,
  createEtaClient
}
