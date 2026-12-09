const mongoose = require('mongoose')

const Schema = mongoose.Schema

const OtpSchema = new Schema(
  {
    email: {
      type: String,
      index: true
    },
    phone: {
      type: String,
      index: true
    },
    otpHash: {
      type: String,
      required: true
    },
    purpose: {
      type: String,
      default: 'verify'
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true
    },
    verifiedAt: {
      type: Date
    },
    used: {
      type: Boolean,
      default: false
    }
  },
  { timestamps: true }
)

module.exports = mongoose.model('Otp', OtpSchema)
