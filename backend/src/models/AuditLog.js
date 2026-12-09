const { BaseModel, sequelize, DataTypes, ID, FK, text, json } = require('./base');

// Organization-wide audit log of critical actions (auth, user/project admin, decisions, implementation).
class AuditLog extends BaseModel {}

AuditLog.init(
  {
    id: ID,
    actorId: FK(),
    actorName: { type: DataTypes.TEXT },
    actorRole: { type: DataTypes.TEXT },
    action: text('action', { allowNull: false }),
    entity: { type: DataTypes.TEXT },
    entityId: { type: DataTypes.TEXT },
    details: json(),
    ip: { type: DataTypes.TEXT },
  },
  { sequelize, modelName: 'AuditLog', tableName: 'audit_logs' }
);

module.exports = AuditLog;
