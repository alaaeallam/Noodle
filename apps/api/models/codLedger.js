const mongoose = require('mongoose')
const Schema = mongoose.Schema

const codLedgerSchema = new Schema(
  {
    idempotencyKey: {
      type: String,
      required: true,
      unique: true
    },
    rider: {
      type: Schema.Types.ObjectId,
      ref: 'Rider',
      required: true,
      index: true
    },
    order: {
      type: Schema.Types.ObjectId,
      ref: 'Order',
      default: null
    },
    orderId: {
      type: String,
      default: null,
      index: true
    },
    entryType: {
      type: String,
      enum: ['COLLECTED', 'HANDOVER', 'ADJUSTMENT'],
      required: true
    },
    amount: {
      type: Number,
      required: true
    },
    currency: {
      type: String,
      default: 'EGP'
    },
    reference: {
      type: String,
      default: null
    },
    note: {
      type: String,
      default: null
    },
    recordedBy: {
      actorType: { type: String, default: null },
      actorId: { type: String, default: null }
    },
    settledAt: {
      type: Date,
      default: Date.now
    }
  },
  { timestamps: true }
)

module.exports = mongoose.model('CodLedger', codLedgerSchema)
