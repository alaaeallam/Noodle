const mongoose = require('mongoose')
const { itemSchema } = require('./item')
const {
  payment_status,
  order_status,
  payment_method
} = require('../helpers/enum')
const { pointSchema } = require('./point')
const { couponSchema } = require('./coupon')
const { messageSchema } = require('./message')
const { v4 } = require('uuid')
const Schema = mongoose.Schema

const orderSchema = new Schema(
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
      unique: true
    },
    deliveryAddress: {
      location: {
        type: pointSchema
      },
      deliveryAddress: { type: String, required: true },
      details: { type: String },
      label: { type: String, required: true },
      id: { type: String, default: () => v4() }
    },
    items: [itemSchema],
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User'
    },
    orderSource: {
      type: String,
      enum: ['CUSTOMER', 'POS'],
      default: 'CUSTOMER'
    },
    customerName: { type: String, default: null },
    customerPhone: { type: String, default: null },
    paymentStatus: {
      type: String,
      enum: payment_status,
      default: payment_status[0]
    },
    review: {
      type: Schema.Types.ObjectId,
      ref: 'Review'
    },
    // TODO: TBD, which status is this and what is it used for
    // i think we need only order_status(rename it to orderStatus)
    // and payment_status(paymentStatus)
    orderStatus: {
      type: String,
      enum: order_status
    },
    // TODO: TBD, we should show rider to collect cash and how much before marking order delivered?
    paidAmount: { type: Number },
    itemsSubtotal: { type: Number, default: 0 },
    discountAmount: { type: Number, default: 0 },
    netItemsSubtotal: { type: Number, default: 0 },
    orderAmount: { type: Number, required: true },
    deliveryCharges: { type: Number },
    taxRate: { type: Number, default: 0 },
    commissionRate: { type: Number, default: null },
    currency: { type: String, default: 'EGP' },
    paymentMethod: {
      enum: payment_method,
      type: String,
      required: true,
      default: payment_method[0]
    },
    reason: { type: String },
    instructions: { type: String },
    // should we save original amount before discount also?
    // also show these details on order modal
    coupon: { type: couponSchema },
    tipping: {
      type: Number,
      default: 0,
      set: v => +parseFloat(v).toFixed(2)
    },
    isPickedUp: {
      type: Boolean,
      default: false
    },
    // Restaurant-side signal that the food is ready for the assigned rider
    // to collect. Distinct from orderStatus/PICKED, which is the rider's
    // own confirmation that they physically have the order.
    isReadyToPickUp: {
      type: Boolean,
      default: false
    },
    taxationAmount: {
      type: Number,
      default: 0,
      set: v => +parseFloat(v).toFixed(2)
    },
    // TODO: TBD, should we show rider information when order is completed?
    // do we store times at which status get updated
    rider: {
      type: Schema.Types.ObjectId,
      ref: 'Rider'
    },
    completionTime: { type: Date },
    orderDate: {
      type: Date,
      default: Date.now
    },
    statusHistory: [
      {
        status: { type: String },
        actorType: { type: String },
        actorId: { type: String, default: null },
        reason: { type: String, default: null },
        at: { type: Date, default: Date.now }
      }
    ],
    expectedTime: {
      type: Date,
      default: null
    },
    preparationTime: {
      type: Date,
      default: null
    },
    acceptedAt: {
      type: Date,
      default: null
    },
    pickedAt: {
      type: Date,
      default: null
    },
    deliveredAt: {
      type: Date,
      default: null
    },
    cancelledAt: {
      type: Date,
      default: null
    },
    assignedAt: {
      type: Date,
      default: null
    },
    chat: { type: [messageSchema], default: [] },
    chatLastReadByRider: {
      type: Date,
      default: null
    },
    isActive: {
      type: Boolean,
      default: true
    },
    isRinged: {
      type: Boolean,
      default: true
    },
    isRiderRinged: {
      type: Boolean,
      default: true
    },
    supportAlerts: {
      pendingWarnedAt: { type: Date, default: null },
      noRiderAlertedAt: { type: Date, default: null },
      lateAlertedAt: { type: Date, default: null }
    },
    paymentGateway: {
      provider: { type: String, default: null },
      intentionId: { type: String, default: null },
      transactionId: { type: String, default: null },
      refundId: { type: String, default: null },
      refundedAt: { type: Date, default: null }
    },
    proofOfDelivery: {
      otpCode: { type: String, default: null },
      otpRequired: { type: Boolean, default: false },
      verifiedAt: { type: Date, default: null },
      verifiedBy: { type: String, default: null },
      photoUrl: { type: String, default: null },
      note: { type: String, default: null }
    },
    etaReceipt: {
      uuid: { type: String, default: null },
      status: {
        type: String,
        enum: ['PENDING', 'SUBMITTED', 'VALID', 'INVALID', 'FAILED', null],
        default: null
      },
      submittedAt: { type: Date, default: null },
      lastError: { type: String, default: null }
    }
  },
  { timestamps: true }
)
module.exports = mongoose.model('Order', orderSchema)
