const { Notification, User, ProjectMember } = require('../models');

async function notify(userIds, payload) {
  const ids = [...new Set((Array.isArray(userIds) ? userIds : [userIds]).filter(Boolean).map(String))];
  if (!ids.length) return [];
  return Notification.bulkCreate(ids.map((user) => ({ user, ...payload })));
}

async function notifyAdmins(payload, excludeId) {
  const admins = await User.findAll({ where: { role: 'admin', isActive: true }, attributes: ['id'] });
  return notify(admins.map((a) => a._id).filter((id) => String(id) !== String(excludeId || '')), payload);
}

async function reviewerIds(projectId) {
  if (!projectId) return [];
  const rows = await ProjectMember.findAll({ where: { projectId: String(projectId), role: 'reviewer' }, attributes: ['userId'] });
  return rows.map((r) => String(r.userId));
}

async function notifyProjectReviewers(projectId, payload, excludeId) {
  const ids = await reviewerIds(projectId);
  return notify(ids.filter((id) => id !== String(excludeId || '')), payload);
}

module.exports = { notify, notifyAdmins, notifyProjectReviewers, reviewerIds };
