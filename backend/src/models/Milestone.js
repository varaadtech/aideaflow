const mongoose = require('mongoose');

const milestoneSchema = new mongoose.Schema(
  {
    implementation: { type: mongoose.Schema.Types.ObjectId, ref: 'Implementation', required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    dueDate: Date,
    status: { type: String, enum: ['pending', 'in_progress', 'completed', 'delayed'], default: 'pending' },
    completedAt: Date,
    order: { type: Number, default: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Milestone', milestoneSchema);
