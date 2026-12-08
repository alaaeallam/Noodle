const mongoose = require('mongoose')
const Schema = mongoose.Schema

const integrationEventSchema = new Schema(
  {
    idempotencyKey: {
      type: String,
      required: true,
      unique: true
    },
    target: {
      type: String,
      enum: ['ERPNEXT', 'CHATWOOT'],
      default: 'ERPNEXT',
      required: true
    },
    eventType: {
      type: String,
      enum: [
        'ORDER_DELIVERED',
        'ORDER_CANCELLED_PAID',
        'PAYOUT_TRANSFERRED',
        'REFUND_ISSUED'
      ],
      required: true
    },
    entityType: {
      type: String,
      enum: ['Order', 'WithdrawRequest'],
      required: true
    },
    entityId: {
      type: String,
      required: true
    },
    orderId: {
      type: String,
      default: null,
      index: true
    },
    payload: {
      type: Schema.Types.Mixed,
      required: true
    },
    status: {
      type: String,
      enum: ['PENDING', 'PROCESSING', 'SYNCED', 'FAILED', 'DEAD_LETTER'],
      default: 'PENDING',
      index: true
    },
    attempts: {
      type: Number,
      default: 0
    },
    lastError: {
      type: String,
      default: null
    },
    externalDocType: {
      type: String,
      default: null
    },
    externalDocName: {
      type: String,
      default: null
    },
    syncedAt: {
      type: Date,
      default: null
    }
  },
  { timestamps: true }
)

module.exports = mongoose.model('IntegrationEvent', integrationEventSchema)
