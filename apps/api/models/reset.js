const mongoose = require('mongoose')

const Schema = mongoose.Schema

const ResetSchema = new Schema(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User'
    },
    token: {
      type: String,
      required: true
    },
    otpHash: {
      type: String
    },
    expiresAt: {
      type: Date
    },
    used: {
      type: Boolean,
      default: false
    }
  },
  { timestamps: true }
)

module.exports = mongoose.model('Reset', ResetSchema)
