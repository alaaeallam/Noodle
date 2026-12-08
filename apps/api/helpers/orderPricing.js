const roundMoney = value => {
  const num = Number(value)
  if (!Number.isFinite(num)) return 0
  return +num.toFixed(2)
}

const computeDeliveryCharges = ({ isPickedUp, distanceKm, configuration }) => {
  if (isPickedUp) return 0
  const rate = Number(configuration?.deliveryRate || 0)
  const safeRate = Number.isFinite(rate) ? Math.max(0, rate) : 0
  if (configuration?.costType === 'fixed') {
    return roundMoney(safeRate)
  }
  const dist = Number(distanceKm)
  const km = Math.max(1, Math.ceil(Number.isFinite(dist) ? dist : 0))
  return roundMoney(km * safeRate)
}

const validateTipping = ({ tipping, isPickedUp }) => {
  if (isPickedUp) return 0
  if (tipping === undefined || tipping === null) return 0
  const num = Number(tipping)
  if (!Number.isFinite(num) || num < 0) {
    throw new Error('Invalid tipping amount')
  }
  return roundMoney(num)
}

const computeItemsSubtotal = itemsData => {
  if (!Array.isArray(itemsData) || itemsData.length === 0) {
    throw new Error('Order items are required')
  }
  let total = 0
  for (const item of itemsData) {
    const qty = Number(item.quantity)
    if (!Number.isInteger(qty) || qty < 1) {
      throw new Error('Invalid item quantity')
    }
    let itemPrice = Number(item.variation?.price || 0)
    if (!Number.isFinite(itemPrice) || itemPrice < 0) {
      throw new Error('Invalid item variation price')
    }
    if (Array.isArray(item.addons) && item.addons.length > 0) {
      for (const addon of item.addons) {
        const defaultOptions = Array.isArray(addon.defaultOptions)
          ? addon.defaultOptions.map(String)
          : []
        const options = Array.isArray(addon.options) ? addon.options : []
        for (const option of options) {
          if (!option) continue
          const optionId = option._id ? String(option._id) : ''
          const isDefault = optionId && defaultOptions.includes(optionId)
          if (!isDefault) {
            const optPrice = Number(option.price || 0)
            if (Number.isFinite(optPrice) && optPrice >= 0) {
              itemPrice += optPrice
            }
          }
        }
      }
    }
    total += itemPrice * qty
  }
  return roundMoney(total)
}

const computeOrderFinancials = ({
  itemsData,
  coupon,
  isPickedUp,
  deliveryCharges,
  taxRate,
  tipping,
  commissionRate,
  currency
}) => {
  const itemsSubtotal = computeItemsSubtotal(itemsData)
  const rawDiscount = coupon && Number(coupon.discount) > 0 ? Number(coupon.discount) : 0
  const discountPercent = Number.isFinite(rawDiscount)
    ? Math.min(100, Math.max(0, rawDiscount))
    : 0
  const discountAmount = roundMoney((itemsSubtotal * discountPercent) / 100)
  const netItemsSubtotal = roundMoney(Math.max(0, itemsSubtotal - discountAmount))
  const rawDelivery = Number(deliveryCharges || 0)
  const safeDeliveryCharges = isPickedUp
    ? 0
    : roundMoney(Math.max(0, Number.isFinite(rawDelivery) ? rawDelivery : 0))
  const parsedTax = Number(taxRate)
  const safeTaxRate = Number.isFinite(parsedTax) && parsedTax > 0 ? parsedTax : 0
  const taxationAmount = roundMoney(
    ((netItemsSubtotal + safeDeliveryCharges) * safeTaxRate) / 100
  )
  const safeTipping = validateTipping({ tipping, isPickedUp })
  const orderAmount = roundMoney(
    netItemsSubtotal + safeDeliveryCharges + taxationAmount + safeTipping
  )
  const parsedCommission = Number(commissionRate)
  const safeCommissionRate =
    Number.isFinite(parsedCommission) && parsedCommission >= 0 ? parsedCommission : 0

  return {
    itemsSubtotal,
    discountAmount,
    netItemsSubtotal,
    deliveryCharges: safeDeliveryCharges,
    taxRate: safeTaxRate,
    taxationAmount,
    tipping: safeTipping,
    orderAmount,
    commissionRate: safeCommissionRate,
    currency: currency || 'EGP'
  }
}

const computeDeliveredEarnings = ({ order, restaurant }) => {
  const hasOrderCommission =
    order.commissionRate !== undefined &&
    order.commissionRate !== null &&
    Number.isFinite(Number(order.commissionRate))
  const commissionRate = hasOrderCommission
    ? Number(order.commissionRate)
    : Number(restaurant?.commissionRate || 0)

  const deliveryFee = order.isPickedUp ? 0 : roundMoney(order.deliveryCharges || 0)
  const riderDeliveryMetric = order.rider ? deliveryFee : 0
  const tip = order.rider ? roundMoney(order.tipping || 0) : 0
  const tax = roundMoney(order.taxationAmount || 0)

  const hasSnapshotSubtotal =
    order.netItemsSubtotal !== undefined &&
    order.netItemsSubtotal !== null &&
    Number.isFinite(Number(order.netItemsSubtotal)) &&
    (Number(order.netItemsSubtotal) > 0 || Number(order.itemsSubtotal || 0) > 0)

  const netItemsSubtotal = hasSnapshotSubtotal
    ? roundMoney(order.netItemsSubtotal)
    : roundMoney(
      Math.max(
        0,
        Number(order.orderAmount || 0) -
          deliveryFee -
          tax -
          Number(order.tipping || 0)
      )
    )

  const marketplaceCommission = roundMoney(netItemsSubtotal * (commissionRate / 100))
  const deliveryCommission = deliveryFee
  const platformFee = roundMoney(marketplaceCommission + deliveryCommission)
  const storeTotalEarnings = roundMoney(
    Math.max(0, netItemsSubtotal - marketplaceCommission)
  )

  return {
    orderId: order.orderId,
    orderType: order.isPickedUp ? 'PICKUP' : 'DELIVERY',
    paymentMethod: order.paymentMethod,
    platformEarnings: {
      marketplaceCommission,
      deliveryCommission,
      tax,
      platformFee,
      totalEarnings: platformFee
    },
    riderEarnings: {
      riderId: order.rider || undefined,
      deliveryFee: riderDeliveryMetric,
      tip,
      totalEarnings: riderDeliveryMetric
    },
    storeEarnings: {
      storeId: order.restaurant,
      orderAmount: netItemsSubtotal,
      totalEarnings: storeTotalEarnings
    }
  }
}

module.exports = {
  roundMoney,
  computeDeliveryCharges,
  validateTipping,
  computeItemsSubtotal,
  computeOrderFinancials,
  computeDeliveredEarnings
}
