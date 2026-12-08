const mongoose = require('mongoose')
const Schema = mongoose.Schema

const reconciliationReportSchema = new Schema(
  {
    date: {
      type: String,
      required: true,
      unique: true
    },
    status: {
      type: String,
      enum: ['MATCHED', 'MISMATCH', 'ERROR'],
      required: true
    },
    noodleSummary: {
      deliveredCount: { type: Number, default: 0 },
      totalAmount: { type: Number, default: 0 },
      byPaymentMethod: { type: Schema.Types.Mixed, default: {} },
      pendingEventCount: { type: Number, default: 0 },
      failedEventCount: { type: Number, default: 0 },
      deadLetterCount: { type: Number, default: 0 }
    },
    erpSummary: {
      checkedLive: { type: Boolean, default: false },
      journalEntryCount: { type: Number, default: 0 },
      totalDebits: { type: Number, default: 0 }
    },
    discrepancies: [
      {
        code: { type: String },
        message: { type: String },
        orderId: { type: String },
        noodleAmount: { type: Number, default: 0 },
        erpAmount: { type: Number, default: 0 }
      }
    ],
    ranAt: {
      type: Date,
      default: Date.now
    }
  },
  { timestamps: true }
)

module.exports = mongoose.model('ReconciliationReport', reconciliationReportSchema)
