const { Notification } = require('../models');
const { asyncHandler, ApiError } = require('../utils/errors');

exports.list = asyncHandler(async (req, res) => {
  const where = { userId: req.user._id };
  if (req.query.unread === 'true') where.read = false;
  const [notifications, unreadCount] = await Promise.all([
    Notification.findAll({ where, order: [['createdAt', 'DESC']], limit: Math.min(Number(req.query.limit) || 50, 200) }),
    Notification.count({ where: { userId: req.user._id, read: false } }),
  ]);
  res.json({ success: true, notifications, unreadCount });
});

exports.markRead = asyncHandler(async (req, res) => {
  const n = await Notification.findOne({ where: { id: req.params.id, userId: req.user._id } });
  if (!n) throw ApiError.notFound('Notification not found');
  n.read = true;
  await n.save();
  res.json({ success: true, notification: n });
});

exports.markAllRead = asyncHandler(async (req, res) => {
  await Notification.update({ read: true }, { where: { userId: req.user._id, read: false } });
  res.json({ success: true });
});
