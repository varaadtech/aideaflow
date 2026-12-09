const mongoose = require('mongoose');
const { IMPLEMENTATION_STATUSES } = require('../utils/constants');

const implementationSchema = new mongoose.Schema(
  {
    idea: { type: mongoose.Schema.Types.ObjectId, ref: 'Idea', required: true, unique: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    status: { type: String, enum: IMPLEMENTATION_STATUSES, default: 'not_started' },
    progress: { type: Number, min: 0, max: 100, default: 0 },
    startDate: Date,
    targetDate: Date,
    completedDate: Date,
    completionDetails: { type: String, default: '' },
    updates: [
      {
        author: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        authorName: String,
        body: String,
        at: { type: Date, default: Date.now },
      },
    ],
    blockers: [
      {
        description: { type: String, required: true },
        raisedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        raisedByName: String,
        resolved: { type: Boolean, default: false },
        resolvedAt: Date,
        at: { type: Date, default: Date.now },
      },
    ],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Implementation', implementationSchema);
