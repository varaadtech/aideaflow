const mongoose = require('mongoose');

// Stores every AI output, versioned. `type` separates the AI services.
const aiAnalysisSchema = new mongoose.Schema(
  {
    idea: { type: mongoose.Schema.Types.ObjectId, ref: 'Idea', index: true },
    implementation: { type: mongoose.Schema.Types.ObjectId, ref: 'Implementation' },
    type: { type: String, enum: ['evaluation', 'suggestions', 'review_assist', 'impact', 'duplicate_explanation'], required: true },
    provider: { type: String, enum: ['openai', 'demo'], required: true },
    model: String,
    fallbackReason: String, // set when a live call failed and demo output was used instead
    weightedScore: Number,
    result: { type: mongoose.Schema.Types.Mixed, required: true },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);
aiAnalysisSchema.index({ idea: 1, type: 1, createdAt: -1 });

module.exports = mongoose.model('AIAnalysis', aiAnalysisSchema);
