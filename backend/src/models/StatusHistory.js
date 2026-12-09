const { BaseModel, sequelize, DataTypes, ID, FK } = require('./base');

class StatusHistory extends BaseModel {}

StatusHistory.init(
  {
    id: ID,
    ideaId: FK(false),
    from: { type: DataTypes.TEXT, field: 'from_status' },
    to: { type: DataTypes.TEXT, allowNull: false, field: 'to_status' },
    changedById: FK(),
    changedByName: { type: DataTypes.TEXT },
    role: { type: DataTypes.TEXT }, // employee | reviewer | admin | system
    note: { type: DataTypes.TEXT },
  },
  { sequelize, modelName: 'StatusHistory', tableName: 'status_history' }
);

module.exports = StatusHistory;
