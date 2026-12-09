const { BaseModel, sequelize, DataTypes, ID, FK, num, textArray, oneOf } = require('./base');
const { RELATIONSHIPS } = require('../utils/constants');

class DuplicateRelationship extends BaseModel {}

DuplicateRelationship.init(
  {
    id: ID,
    ideaId: FK(false),
    relatedIdeaId: FK(false),
    similarity: num({ allowNull: false, validate: { min: 0, max: 1 } }),
    relationship: oneOf(RELATIONSHIPS),
    method: oneOf(['embedding', 'local']),
    explanation: { type: DataTypes.TEXT },
    sharedAspects: textArray(),
    alreadyCovered: textArray(),
    additionalValue: textArray(),
    combinationSuggestion: { type: DataTypes.TEXT },
    provider: { type: DataTypes.TEXT },
    status: oneOf(['detected', 'linked', 'merge_proposed', 'dismissed'], { defaultValue: 'detected' }),
  },
  { sequelize, modelName: 'DuplicateRelationship', tableName: 'duplicate_relationships' }
);

module.exports = DuplicateRelationship;
