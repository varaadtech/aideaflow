/** Periodic role-aware reminders: pending reviews (reviewers) and delayed implementations (admins). */
const { Idea, Project, Implementation, Notification, User } = require('../models');

const DAY = 864e5;

async function alreadyNotified(user, type, idea, withinDays = 3) {
  return Notification.exists({ user, type, idea, createdAt: { $gte: new Date(Date.now() - withinDays * DAY) } });
}

async function runReminders() {
  const stale = await Idea.find({ status: 'submitted', submittedAt: { $lte: new Date(Date.now() - 3 * DAY) } }).select('ideaId title project');
  for (const idea of stale) {
    const p = await Project.findById(idea.project).select('reviewers');
    for (const r of p?.reviewers || []) {
      if (!(await alreadyNotified(r, 'pending_review_reminder', idea._id))) {
        await Notification.create({ user: r, type: 'pending_review_reminder', title: 'Pending review reminder', message: `${idea.ideaId} “${idea.title}” has been waiting more than 3 days`, link: `/reviewer/ideas/${idea._id}`, idea: idea._id, project: idea.project });
      }
    }
  }
  const late = await Implementation.find({ status: { $in: ['planning', 'in_progress', 'on_hold'] }, targetDate: { $lt: new Date() } }).populate('idea', 'ideaId title');
  const admins = await User.find({ role: 'admin', isActive: true }).select('_id');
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
