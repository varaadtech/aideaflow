const { BaseModel, sequelize, DataTypes, ID, FK, text, date, oneOf } = require('./base');
const { IMPLEMENTATION_STATUSES } = require('../utils/constants');

// `updates` and `blockers` (embedded arrays in MongoDB) live in implementation_updates / implementation_blockers.
class Implementation extends BaseModel {}

Implementation.init(
  {
    id: ID,
    ideaId: { ...FK(false), unique: true },
    ownerId: FK(),
    status: oneOf(IMPLEMENTATION_STATUSES, { defaultValue: 'not_started' }),
    progress: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, validate: { min: 0, max: 100 } },
    startDate: date(),
    targetDate: date(),
    completedDate: date(),
    completionDetails: text('completionDetails', { allowNull: false, defaultValue: '' }),
    createdById: FK(),
  },
  { sequelize, modelName: 'Implementation', tableName: 'implementations' }
);

module.exports = Implementation;
