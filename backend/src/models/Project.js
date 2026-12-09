const mongoose = require('mongoose');

const projectSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    description: { type: String, trim: true, default: '' },
    department: { type: String, trim: true, default: 'General' },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    employees: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    reviewers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    startDate: Date,
    endDate: Date,
    status: { type: String, enum: ['active', 'on_hold', 'completed', 'archived'], default: 'active' },
    strategicGoals: [{ type: String }], // used by the AI strategic-alignment criterion
    color: { type: String, default: 'indigo' },
    // The company-wide "Organization" project: every employee is a member and cannot be removed.
    organizationWide: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Project', projectSchema);
