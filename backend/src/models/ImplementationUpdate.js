const { BaseModel, sequelize, DataTypes, ID, FK } = require('./base');

// Was the embedded Implementation.updates[] array.
class ImplementationUpdate extends BaseModel {}
ImplementationUpdate.hidden = ['implementationId'];

ImplementationUpdate.init(
  {
    id: ID,
    implementationId: FK(false),
    authorId: FK(),
    authorName: { type: DataTypes.TEXT },
    body: { type: DataTypes.TEXT },
    at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { sequelize, modelName: 'ImplementationUpdate', tableName: 'implementation_updates', timestamps: false }
);

module.exports = ImplementationUpdate;
