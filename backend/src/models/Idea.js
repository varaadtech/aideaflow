const mongoose = require('mongoose');
const { IDEA_STATUSES } = require('../utils/constants');

const ideaSchema = new mongoose.Schema(
  {
    ideaId: { type: String, required: true, unique: true }, // human-readable, e.g. IDEA-001
    title: { type: String, required: true, trim: true, maxlength: 160 },
    department: { type: String, required: true, trim: true },
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    problemStatement: { type: String, trim: true, default: '' },
    proposedSolution: { type: String, trim: true, default: '' },
    expectedImpact: { type: String, trim: true, default: '' },
    estimatedCost: { type: Number, min: 0 },
    expectedTimeSavings: { type: String, trim: true, default: '' },
    supportingExplanation: { type: String, trim: true, default: '' },
    attachments: [{ name: String, url: String, size: Number }], // future-ready
    status: { type: String, enum: IDEA_STATUSES, default: 'draft', index: true },
    aiScore: { type: Number, min: 0, max: 100 },
    aiProvider: { type: String },
    linkedIdeas: [{ idea: { type: mongoose.Schema.Types.ObjectId, ref: 'Idea' }, relation: String, linkedAt: Date }],
    mergeProposals: [
      {
        idea: { type: mongoose.Schema.Types.ObjectId, ref: 'Idea' },
        proposedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        note: String,
        status: { type: String, enum: ['proposed', 'accepted', 'declined'], default: 'proposed' },
        at: Date,
      },
    ],
    lastReviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    revisionCount: { type: Number, default: 0 },
    submittedAt: Date,
    decidedAt: Date,
  },
  { timestamps: true }
);

ideaSchema.index({ title: 'text', problemStatement: 'text', proposedSolution: 'text', expectedImpact: 'text' });

ideaSchema.methods.fullText = function fullText() {
  return [this.title, this.problemStatement, this.proposedSolution, this.expectedImpact, this.supportingExplanation]
    .filter(Boolean)
    .join('\n');
};

module.exports = mongoose.model('Idea', ideaSchema);
