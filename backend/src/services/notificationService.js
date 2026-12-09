const { Notification, User, Project } = require('../models');

async function notify(userIds, payload) {
  const ids = [...new Set((Array.isArray(userIds) ? userIds : [userIds]).filter(Boolean).map(String))];
  if (!ids.length) return [];
  return Notification.insertMany(ids.map((user) => ({ user, ...payload })));
}

async function notifyAdmins(payload, excludeId) {
  const admins = await User.find({ role: 'admin', isActive: true }).select('_id');
  return notify(admins.map((a) => a._id).filter((id) => String(id) !== String(excludeId || '')), payload);
}

async function notifyProjectReviewers(projectId, payload, excludeId) {
  const project = await Project.findById(projectId).select('reviewers');
  if (!project) return [];
  return notify(project.reviewers.filter((id) => String(id) !== String(excludeId || '')), payload);
}

module.exports = { notify, notifyAdmins, notifyProjectReviewers };
