/** Periodic role-aware reminders: pending reviews (reviewers) and delayed implementations (admins). */
const { Op } = require('sequelize');
const { Idea, Implementation, Notification, User } = require('../models');
const { reviewerIds } = require('./notificationService');

const DAY = 864e5;

async function alreadyNotified(user, type, idea, withinDays = 3) {
  const n = await Notification.findOne({
    where: { userId: String(user), type, ideaId: String(idea), createdAt: { [Op.gte]: new Date(Date.now() - withinDays * DAY) } },
    attributes: ['id'],
  });
  return Boolean(n);
}

async function runReminders() {
  const stale = await Idea.findAll({ where: { status: 'submitted', submittedAt: { [Op.lte]: new Date(Date.now() - 3 * DAY) } }, attributes: Idea.fields('ideaId title project') });
  for (const idea of stale) {
    for (const r of await reviewerIds(idea.project)) {
      if (!(await alreadyNotified(r, 'pending_review_reminder', idea._id))) {
        await Notification.create({ user: r, type: 'pending_review_reminder', title: 'Pending review reminder', message: `${idea.ideaId} “${idea.title}” has been waiting more than 3 days`, link: `/reviewer/ideas/${idea._id}`, idea: idea._id, project: idea.project });
      }
    }
  }
  const late = await Implementation.findAll({
    where: { status: { [Op.in]: ['planning', 'in_progress', 'on_hold'] }, targetDate: { [Op.lt]: new Date() } },
    include: [Implementation.inc('idea', 'ideaId title')],
  });
  const admins = await User.findAll({ where: { role: 'admin', isActive: true }, attributes: ['id'] });
  for (const impl of late) {
    for (const a of admins) {
      if (impl.idea && !(await alreadyNotified(a._id, 'implementation_delayed', impl.idea._id, 7))) {
        await Notification.create({ user: a._id, type: 'implementation_delayed', title: 'Implementation delayed', message: `${impl.idea.ideaId} “${impl.idea.title}” is past its target date`, link: `/admin/implementation/${impl.idea._id}`, idea: impl.idea._id });
      }
    }
  }
}

function startReminders() {
  runReminders().catch((e) => console.error('reminders:', e.message));
  return setInterval(() => runReminders().catch((e) => console.error('reminders:', e.message)), 6 * 60 * 60 * 1000);
}

module.exports = { runReminders, startReminders };
