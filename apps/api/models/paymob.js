const mongoose = require('mongoose')
const {
  payment_status,
  order_status,
  payment_method
} = require('../helpers/enum')
const { itemSchema } = require('./item')
const { pointSchema } = require('./point')
const { couponSchema } = require('./coupon')

const Schema = mongoose.Schema
const paymobSchema = new Schema(
  {
    zone: {
      type: Schema.Types.ObjectId,
      ref: 'Zone'
    },
    restaurant: {
      type: Schema.Types.ObjectId,
      ref: 'Restaurant'
    },
    orderId: {
      type: String,
      required: true,
      index: true
    },
    deliveryCharges: { type: Number },
    deliveryAddress: {
      location: {
        type: pointSchema
      },
      deliveryAddress: { type: String, required: true },
      details: { type: String },
      label: { type: String, required: true }
    },
    items: [itemSchema],
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User'
    },
    paymentStatus: {
      type: String,
      enum: payment_status,
      default: payment_status[0]
    },
    review: {
      type: Schema.Types.ObjectId,
      ref: 'Review'
    },
    orderStatus: {
      type: String,
      enum: order_status
    },
    orderAmount: { type: Number, required: true },
    itemsSubtotal: { type: Number, default: 0 },
    discountAmount: { type: Number, default: 0 },
    netItemsSubtotal: { type: Number, default: 0 },
    taxRate: { type: Number, default: 0 },
    commissionRate: { type: Number, default: null },
    currency: { type: String, default: 'EGP' },
    paymentMethod: {
      enum: payment_method,
      type: String,
      required: true,
      default: 'PAYMOB'
    },
    isPickedUp: {
      type: Boolean,
      default: false
    },
    coupon: { type: couponSchema },
    completionTime: { type: Date },
    tipping: {
      type: Number,
      default: 0,
      set: v => +parseFloat(v).toFixed(2)
    },
    taxationAmount: {
      type: Number,
      default: 0,
      set: v => +parseFloat(v).toFixed(2)
    },
    orderDate: {
      type: Date,
      default: Date.now
    },
    expectedTime: {
      type: Date,
      default: null
    },
    isActive: {
      type: Boolean,
      default: true
    },
    paymobIntentionId: { type: String, default: null, index: true },
    paymobClientSecret: { type: String, default: null },
    paymobOrderId: { type: String, default: null },
    paymobTransactionId: { type: String, default: null },
    paymobRefundId: { type: String, default: null },
    gatewayStatus: {
      type: String,
      enum: ['PENDING', 'PAID', 'FAILED', 'REFUNDED'],
      default: 'PENDING'
    },
    paidAt: { type: Date, default: null },
    refundedAt: { type: Date, default: null }
  },
  { timestamps: true }
)

module.exports = mongoose.model('Paymob', paymobSchema)
