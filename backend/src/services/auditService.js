const { AuditLog } = require('../models');

async function audit(req, action, entity, entityId, details) {
  try {
    await AuditLog.create({
      actor: req?.user?._id,
      actorName: req?.user?.name || 'system',
      actorRole: req?.user?.role || 'system',
      action,
      entity,
      entityId: entityId ? String(entityId) : undefined,
      details,
      ip: req?.ip,
    });
  } catch (e) {
    console.error('Audit log failed:', e.message);
  }
}

module.exports = { audit };
