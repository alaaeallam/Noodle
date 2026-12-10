const dotenv = require('dotenv')
const path = require('path')
dotenv.config({
  path: path.join(__dirname, '.env')
})
module.exports = {
  NODE_ENV: process.env.NODE_ENV,
  SERVER_URL: process.env.SERVER_URL,
  PORT: process.env.PORT,
  CONNECTION_STRING: process.env.CONNECTION_STRING,
  RESET_PASSWORD_LINK: process.env.RESET_PASSWORD_LINK,
  STRIPE_WEBHOOK_ENDPOINT_SECRET: process.env.STRIPE_WEBHOOK_ENDPOINT_SECRET,
  DASHBOARD_URL: process.env.DASHBOARD_URL,
  WEB_URL: process.env.WEB_URL,
  ORDER_DETAIL_WEB_URL: process.env.ORDER_DETAIL_WEB_URL,
  SENTRY_DSN: process.env.SENTRY_DSN,
  ZAPIER_WEBHOOK_URL: process.env.ZAPIER_WEBHOOK_URL,
  REDIS_HOST: process.env.REDIS_HOST,
  REDIS_PASSWORD: process.env.REDIS_PASSWORD,
  REDIS_PORT: process.env.REDIS_PORT,
  SUPPORT_API_TOKEN: process.env.SUPPORT_API_TOKEN || '',
  ERPNEXT_SYNC_ENABLED: process.env.ERPNEXT_SYNC_ENABLED === 'true',
  ERPNEXT_URL: (process.env.ERPNEXT_URL || '').replace(/\/+$/, ''),
  ERPNEXT_API_KEY: process.env.ERPNEXT_API_KEY || '',
  ERPNEXT_API_SECRET: process.env.ERPNEXT_API_SECRET || '',
  ERPNEXT_COMPANY: process.env.ERPNEXT_COMPANY || 'Noodle',
  ERPNEXT_CURRENCY: process.env.ERPNEXT_CURRENCY || 'EGP',
  ERPNEXT_ACCOUNTS: {
    codClearing: process.env.ERPNEXT_ACCOUNT_COD_CLEARING || 'COD Cash Clearing',
    cardClearing: process.env.ERPNEXT_ACCOUNT_CARD_CLEARING || 'Card Payment Clearing',
    restaurantPayable: process.env.ERPNEXT_ACCOUNT_RESTAURANT_PAYABLE || 'Creditors',
    commissionIncome:
      process.env.ERPNEXT_ACCOUNT_COMMISSION_INCOME || 'Marketplace Commission Income',
    deliveryIncome:
      process.env.ERPNEXT_ACCOUNT_DELIVERY_INCOME || 'Delivery Fee Income',
    vatPayable: process.env.ERPNEXT_ACCOUNT_VAT_PAYABLE || 'VAT Payable',
    tipsPayable: process.env.ERPNEXT_ACCOUNT_TIPS_PAYABLE || 'Rider Tips Payable',
    bank: process.env.ERPNEXT_ACCOUNT_BANK || 'Bank Account'
  },
  SUPPORT_WATCHERS_ENABLED: process.env.SUPPORT_WATCHERS_ENABLED === 'true',
  SUPPORT_WEBHOOK_URL: process.env.SUPPORT_WEBHOOK_URL || '',
  SUPPORT_WEBHOOK_SECRET: process.env.SUPPORT_WEBHOOK_SECRET || '',
  CHATWOOT_HMAC_SECRET: process.env.CHATWOOT_HMAC_SECRET || '',
  RESTAURANT_TIMEOUT_WARN_MIN: Number(
    process.env.RESTAURANT_TIMEOUT_WARN_MIN || 5
  ),
  RESTAURANT_TIMEOUT_CANCEL_MIN: Number(
    process.env.RESTAURANT_TIMEOUT_CANCEL_MIN || 10
  ),
  NO_RIDER_ALERT_MIN: Number(process.env.NO_RIDER_ALERT_MIN || 15),
  LATE_DELIVERY_GRACE_MIN: Number(process.env.LATE_DELIVERY_GRACE_MIN || 10),
  STRIPE_ORPHAN_MIN: Number(process.env.STRIPE_ORPHAN_MIN || 5),
  PAYMOB_ENABLED: process.env.PAYMOB_ENABLED === 'true',
  PAYMOB_BASE_URL: (
    process.env.PAYMOB_BASE_URL || 'https://accept.paymob.com'
  ).replace(/\/+$/, ''),
  PAYMOB_SECRET_KEY: process.env.PAYMOB_SECRET_KEY || '',
  PAYMOB_PUBLIC_KEY: process.env.PAYMOB_PUBLIC_KEY || '',
  PAYMOB_HMAC_SECRET: process.env.PAYMOB_HMAC_SECRET || '',
  PAYMOB_INTEGRATION_IDS: (process.env.PAYMOB_INTEGRATION_IDS || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean)
    .map(v => (/^\d+$/.test(v) ? Number(v) : v)),
  POD_OTP_REQUIRED: process.env.POD_OTP_REQUIRED === 'true',
  ETA_ENABLED: process.env.ETA_ENABLED === 'true',
  ETA_ENV: process.env.ETA_ENV || 'preprod',
  ETA_CLIENT_ID: process.env.ETA_CLIENT_ID || '',
  ETA_CLIENT_SECRET: process.env.ETA_CLIENT_SECRET || '',
  ETA_POS_SERIAL: process.env.ETA_POS_SERIAL || 'NOODLE-POS-001',
  ETA_POS_OS_VERSION: process.env.ETA_POS_OS_VERSION || 'Linux',
  ETA_SELLER: {
    rin: process.env.ETA_SELLER_RIN || '',
    companyTradeName: process.env.ETA_SELLER_NAME || 'BTB',
    branchCode: process.env.ETA_BRANCH_CODE || '0',
    activityCode: process.env.ETA_ACTIVITY_CODE || '5610',
    country: 'EG',
    governate: process.env.ETA_BRANCH_GOVERNATE || 'Cairo',
    regionCity: process.env.ETA_BRANCH_CITY || 'Cairo',
    street: process.env.ETA_BRANCH_STREET || 'Mokattam',
    buildingNumber: process.env.ETA_BRANCH_BUILDING || '1'
  }
}
