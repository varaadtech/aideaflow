const mongoose = require('mongoose');
const { RELATIONSHIPS } = require('../utils/constants');

const duplicateRelationshipSchema = new mongoose.Schema(
  {
    idea: { type: mongoose.Schema.Types.ObjectId, ref: 'Idea', required: true, index: true },
    relatedIdea: { type: mongoose.Schema.Types.ObjectId, ref: 'Idea', required: true },
    similarity: { type: Number, min: 0, max: 1, required: true },
    relationship: { type: String, enum: RELATIONSHIPS, required: true },
    method: { type: String, enum: ['embedding', 'local'], required: true },
    explanation: String,
    sharedAspects: [String],
    alreadyCovered: [String],
    additionalValue: [String],
    combinationSuggestion: String,
    provider: { type: String, enum: ['openai', 'demo'] },
    status: { type: String, enum: ['detected', 'linked', 'merge_proposed', 'dismissed'], default: 'detected' },
  },
  { timestamps: true }
);
duplicateRelationshipSchema.index({ idea: 1, relatedIdea: 1 }, { unique: true });

module.exports = mongoose.model('DuplicateRelationship', duplicateRelationshipSchema);
