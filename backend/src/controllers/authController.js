const { Op } = require('sequelize');
const { User } = require('../models');
const { signToken } = require('../middleware/auth');
const { asyncHandler, ApiError, validate } = require('../utils/errors');
const { audit } = require('../services/auditService');
const { notifyAdmins } = require('../services/notificationService');
const { ROLES } = require('../utils/constants');

const withProjects = (id) => User.findByPk(id, { include: [User.inc('assignedProjects', 'name code status color')] });
const byIdentifier = (identifier) => ({ [Op.or]: [{ email: identifier }, { username: identifier }] });

// POST /api/auth/login  { identifier | email | username, password }
exports.login = asyncHandler(async (req, res) => {
  const identifier = String(req.body.identifier || req.body.email || req.body.username || '').trim().toLowerCase();
  const { password } = req.body;
  if (!identifier || !password) throw ApiError.badRequest('Email/username and password are required');
  const user = await User.scope('withPassword').findOne({ where: byIdentifier(identifier) });
  if (!user || !(await user.comparePassword(password))) {
    await audit({ ip: req.ip }, 'auth.login_failed', 'User', null, { identifier });
    throw ApiError.unauthorized('Invalid credentials');
  }
  if (!user.isActive) throw ApiError.forbidden('This account has been deactivated. Contact your administrator.');
  user.lastLoginAt = new Date();
  await user.save();
  req.user = user;
  await audit(req, 'auth.login', 'User', user._id);
  res.json({ success: true, token: signToken(user), user: await withProjects(user._id) });
});

// POST /api/auth/logout — JWT is stateless; client discards the token. Logged for the audit trail.
exports.logout = asyncHandler(async (req, res) => {
  await audit(req, 'auth.logout', 'User', req.user._id);
  res.json({ success: true, message: 'Signed out' });
});

// GET /api/auth/me
exports.me = asyncHandler(async (req, res) => {
  res.json({ success: true, user: await withProjects(req.user._id) });
});

// POST /api/auth/register (admin only) — same as creating a user
exports.register = asyncHandler(async (req, res) => {
  validate(req.body, {
    name: { required: true, type: 'string', label: 'Full name' },
    username: { required: true, type: 'string', pattern: /^[a-z0-9._-]{3,40}$/i, patternMessage: 'Username: 3–40 letters, numbers, dots, dashes' },
    email: { required: true, type: 'string', pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, patternMessage: 'Enter a valid email' },
    password: { required: true, type: 'string', minLength: 8, label: 'Password' },
    role: { required: true, enum: ROLES },
  });
  const { name, username, email, password, role, department, title, isActive } = req.body;
  const user = await User.create({ name, username: username.toLowerCase(), email, password, role, department, title, isActive });
  await audit(req, 'user.create', 'User', user._id, { role: user.role });
  res.status(201).json({ success: true, user: user.toSafeJSON() });
});

// POST /api/auth/forgot-password — no email infrastructure in the demo: notifies admins to reset.
exports.forgotPassword = asyncHandler(async (req, res) => {
  const identifier = String(req.body.identifier || req.body.email || '').trim().toLowerCase();
  if (identifier) {
    const user = await User.findOne({ where: byIdentifier(identifier) });
    if (user) {
      await notifyAdmins({ type: 'password_reset_request', title: 'Password reset requested', message: `${user.name} (${user.email}) requested a password reset.`, link: '/admin/users' });
      await audit({ ip: req.ip, user }, 'auth.password_reset_requested', 'User', user._id);
    }
  }
  // Same response either way to avoid account enumeration
  res.json({ success: true, message: 'If an account exists, an administrator has been notified to reset your password.' });
});

// POST /api/auth/change-password
exports.changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!newPassword || newPassword.length < 8) throw ApiError.badRequest('New password must be at least 8 characters');
  const user = await User.scope('withPassword').findByPk(req.user._id);
  if (!(await user.comparePassword(currentPassword || ''))) throw ApiError.badRequest('Current password is incorrect');
  user.password = newPassword;
  await user.save();
  await audit(req, 'auth.password_changed', 'User', user._id);
  res.json({ success: true, message: 'Password updated' });
});
