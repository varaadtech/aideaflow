const { User } = require('../models');
const { signToken } = require('../middleware/auth');
const { asyncHandler, ApiError, validate } = require('../utils/errors');
const { audit } = require('../services/auditService');
const { notifyAdmins } = require('../services/notificationService');
const { syncOrgMembership } = require('../services/organizationService');
const { ROLES } = require('../utils/constants');

const populateUser = (q) => q.populate('assignedProjects', 'name code status color');

// POST /api/auth/login  { identifier | email | username, password }
exports.login = asyncHandler(async (req, res) => {
  const identifier = String(req.body.identifier || req.body.email || req.body.username || '').trim().toLowerCase();
  const { password } = req.body;
  if (!identifier || !password) throw ApiError.badRequest('Email/username and password are required');
  const user = await User.findOne({ $or: [{ email: identifier }, { username: identifier }] }).select('+password');
  if (!user || !(await user.comparePassword(password))) {
    await audit({ ip: req.ip }, 'auth.login_failed', 'User', null, { identifier });
    throw ApiError.unauthorized('Invalid credentials');
  }
  if (!user.isActive) throw ApiError.forbidden('This account has been deactivated. Contact your administrator.');
  user.lastLoginAt = new Date();
  await user.save();
  req.user = user;
  await audit(req, 'auth.login', 'User', user._id);
  const fresh = await populateUser(User.findById(user._id));
  res.json({ success: true, token: signToken(user), user: fresh });
});

// POST /api/auth/logout — JWT is stateless; client discards the token. Logged for the audit trail.
exports.logout = asyncHandler(async (req, res) => {
  await audit(req, 'auth.logout', 'User', req.user._id);
  res.json({ success: true, message: 'Signed out' });
});

// GET /api/auth/me
exports.me = asyncHandler(async (req, res) => {
  const user = await populateUser(User.findById(req.user._id));
  res.json({ success: true, user });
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
  const user = await User.create({ ...req.body, username: req.body.username.toLowerCase() });
  await syncOrgMembership(); // employees join the mandatory Organization project
  await audit(req, 'user.create', 'User', user._id, { role: user.role });
  res.status(201).json({ success: true, user: user.toSafeJSON() });
});

// POST /api/auth/forgot-password — no email infrastructure in the demo: notifies admins to reset.
exports.forgotPassword = asyncHandler(async (req, res) => {
  const identifier = String(req.body.identifier || req.body.email || '').trim().toLowerCase();
  if (identifier) {
    const user = await User.findOne({ $or: [{ email: identifier }, { username: identifier }] });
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
  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.comparePassword(currentPassword || ''))) throw ApiError.badRequest('Current password is incorrect');
  user.password = newPassword;
  await user.save();
  await audit(req, 'auth.password_changed', 'User', user._id);
  res.json({ success: true, message: 'Password updated' });
});
