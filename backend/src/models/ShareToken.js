const mongoose = require('mongoose');
const crypto = require('crypto');

const shareTokenSchema = new mongoose.Schema(
  {
    token: {
      type: String,
      required: true,
      unique: true,
      default: () => crypto.randomBytes(32).toString('hex'),
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    recordId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'HealthRecord',
      default: null,
    },
    label: {
      type: String,
      default: 'Medical History QR',
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    accessCount: {
      type: Number,
      default: 0,
    },
    lastAccessedAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

// TTL index — MongoDB removes the doc after expiresAt
// The unique index on `token` is already created by the `unique: true` field option above;
// an explicit secondary index would be redundant.
shareTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
shareTokenSchema.index({ userId: 1 });

module.exports = mongoose.model('ShareToken', shareTokenSchema);
