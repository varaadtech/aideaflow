const { BaseModel, sequelize, DataTypes, ID, FK, text, date, oneOf } = require('./base');

class Milestone extends BaseModel {}

Milestone.init(
  {
    id: ID,
    implementationId: FK(false),
    title: text('title', { allowNull: false, trim: true }),
    description: text('description', { allowNull: false, defaultValue: '' }),
    dueDate: date(),
    status: oneOf(['pending', 'in_progress', 'completed', 'delayed'], { defaultValue: 'pending' }),
    completedAt: date(),
    order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'sort_order' },
  },
  { sequelize, modelName: 'Milestone', tableName: 'milestones' }
);

module.exports = Milestone;
