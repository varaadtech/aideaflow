const { BaseModel, sequelize, DataTypes, ID, FK, text, oneOf } = require('./base');

// One embedding per idea per model. Similarity is computed in the application.
class IdeaEmbedding extends BaseModel {}

IdeaEmbedding.init(
  {
    id: ID,
    ideaId: FK(false),
    model: text('model', { allowNull: false }), // e.g. text-embedding-3-small or local-concept-v1
    provider: oneOf(['openai', 'demo']),
    dimensions: { type: DataTypes.INTEGER },
    vector: { type: DataTypes.ARRAY(DataTypes.DOUBLE), allowNull: false },
    textHash: { type: DataTypes.TEXT },
  },
  { sequelize, modelName: 'IdeaEmbedding', tableName: 'idea_embeddings' }
);

module.exports = IdeaEmbedding;
