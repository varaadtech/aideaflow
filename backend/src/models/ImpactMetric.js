const mongoose = require('mongoose');

// Planned values are targets/estimates; actual values are measured results.
// `verified` marks an actual value confirmed by an admin — only verified actuals count as realized impact.
const impactMetricSchema = new mongoose.Schema(
  {
    implementation: { type: mongoose.Schema.Types.ObjectId, ref: 'Implementation', required: true, index: true },
    idea: { type: mongoose.Schema.Types.ObjectId, ref: 'Idea', required: true, index: true },
    key: {
      type: String,
      enum: ['cost_savings', 'hours_saved', 'productivity', 'error_reduction', 'efficiency', 'roi', 'custom'],
      required: true,
    },
    label: { type: String, required: true },
    unit: { type: String, default: '' }, // USD, hours/yr, %
    planned: { type: Number, default: null },
    actual: { type: Number, default: null },
    verified: { type: Boolean, default: false },
    notes: String,
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    measuredAt: Date,
  },
  { timestamps: true }
);

module.exports = mongoose.model('ImpactMetric', impactMetricSchema);
