const { BaseModel, sequelize, DataTypes, ID, FK, bool, date } = require('./base');

// Was the embedded Implementation.blockers[] array.
class ImplementationBlocker extends BaseModel {}
ImplementationBlocker.hidden = ['implementationId'];

ImplementationBlocker.init(
  {
    id: ID,
    implementationId: FK(false),
    description: { type: DataTypes.TEXT, allowNull: false },
    raisedById: FK(),
    raisedByName: { type: DataTypes.TEXT },
    resolved: bool(false),
    resolvedAt: date(),
    at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { sequelize, modelName: 'ImplementationBlocker', tableName: 'implementation_blockers', timestamps: false }
);

module.exports = ImplementationBlocker;
