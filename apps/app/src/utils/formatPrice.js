import i18next from 'i18next'

// Egyptian-pound display, per the brand guide ("EGP formatting").
//   English (LTR):  EGP 120.00
//   Arabic  (RTL):  120.00 ج.م
// Latin digits are kept in Arabic on purpose: they match the digits used in
// inputs, receipts and the admin/store apps, and avoid mixed-digit totals.
//
// Display only — never feed the result back into price maths or the API.

const SYMBOLS = {
  EGP: { latin: 'EGP', arabic: 'ج.م' }
}

const isRTL = () => {
  try {
    return i18next.dir?.(i18next.language) === 'rtl'
  } catch {
    return false
  }
}

// Symbol to show for a currency code in the active language. Falls back to the
// backend-supplied symbol for currencies we don't localise.
export const displayCurrencySymbol = (currency, fallbackSymbol = '') => {
  const entry = SYMBOLS[(currency || '').toUpperCase()]
  if (!entry) return fallbackSymbol
  return isRTL() ? entry.arabic : entry.latin
}

export const formatPrice = (amount, { currency = 'EGP', symbol, decimals = 2 } = {}) => {
  const n = Number(amount)
  const value = Number.isFinite(n) ? n.toFixed(decimals) : (0).toFixed(decimals)
  const sym = displayCurrencySymbol(currency, symbol ?? currency)
  return isRTL() ? `${value} ${sym}` : `${sym} ${value}`
}

export default formatPrice
