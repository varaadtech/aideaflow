const mongoose = require('mongoose');

// One embedding per idea per model. Atlas users can add a vector index on `vector`
// named "idea_embedding_index" and set VECTOR_SEARCH=atlas.
const ideaEmbeddingSchema = new mongoose.Schema(
  {
    idea: { type: mongoose.Schema.Types.ObjectId, ref: 'Idea', required: true, index: true },
    model: { type: String, required: true }, // e.g. text-embedding-3-small or local-concept-v1
    provider: { type: String, enum: ['openai', 'demo'], required: true },
    dimensions: Number,
    vector: { type: [Number], required: true },
    textHash: String,
  },
  { timestamps: true }
);
ideaEmbeddingSchema.index({ idea: 1, model: 1 }, { unique: true });

module.exports = mongoose.model('IdeaEmbedding', ideaEmbeddingSchema);
