const { BaseModel, sequelize, DataTypes, ID, FK, num, json, oneOf } = require('./base');

// Stores every AI output, versioned. `type` separates the AI services.
class AIAnalysis extends BaseModel {}

AIAnalysis.init(
  {
    id: ID,
    ideaId: FK(),
    implementationId: FK(),
    type: oneOf(['evaluation', 'suggestions', 'review_assist', 'impact', 'duplicate_explanation']),
    provider: oneOf(['openai', 'demo']),
    model: { type: DataTypes.TEXT },
    fallbackReason: { type: DataTypes.TEXT }, // set when a live call failed and demo output was used instead
    weightedScore: num(),
    result: json(false),
    requestedById: FK(),
  },
  { sequelize, modelName: 'AIAnalysis', tableName: 'ai_analyses' }
);

module.exports = AIAnalysis;
