const mongoose = require('mongoose');

// Immutable audit trail of reviewer decisions. Never updated or deleted by the API.
const reviewSchema = new mongoose.Schema(
  {
    idea: { type: mongoose.Schema.Types.ObjectId, ref: 'Idea', required: true, index: true },
    reviewer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    reviewerName: String,
    reviewerRole: String,
    action: { type: String, enum: ['move_to_under_review', 'approve', 'reject', 'request_revision', 'park'], required: true },
    comments: { type: String, trim: true, default: '' },
    revisionItems: [String],
    previousStatus: String,
    newStatus: String,
    aiScoreAtDecision: Number,
  },
  { timestamps: true }
);

module.exports = mongoose.model('Review', reviewSchema);
