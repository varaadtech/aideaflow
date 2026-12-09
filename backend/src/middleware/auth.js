const jwt = require('jsonwebtoken');
const config = require('../config/env');
const { User, Project } = require('../models');
const { ApiError, asyncHandler } = require('../utils/errors');

// Verifies the Bearer JWT and loads the active user
const protect = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw ApiError.unauthorized();
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    throw ApiError.unauthorized('Session expired or invalid. Please sign in again.');
  }
  const user = await User.findById(payload.sub);
  if (!user || !user.isActive) throw ApiError.unauthorized('Account not found or deactivated');
  req.user = user;
  next();
});

// Role gate: authorize('admin'), authorize('reviewer','admin')
const authorize = (...roles) => (req, res, next) => {
  if (!req.user) return next(ApiError.unauthorized());
  if (!roles.includes(req.user.role)) return next(ApiError.forbidden(`This action requires role: ${roles.join(' or ')}`));
  next();
};

// Project scoping: admin sees all; employees/reviewers only assigned projects
async function accessibleProjectIds(user) {
  if (user.role === 'admin') return null; // null = unrestricted
  const field = user.role === 'reviewer' ? 'reviewers' : 'employees';
  // Employees can always use the company-wide Organization project.
  const or = [{ [field]: user._id }];
  if (user.role === 'employee') or.push({ organizationWide: true });
  const projects = await Project.find({ $or: or }).select('_id');
  return projects.map((p) => p._id.toString());
}

async function assertProjectAccess(user, projectId) {
  const ids = await accessibleProjectIds(user);
  if (ids && !ids.includes(String(projectId))) throw ApiError.forbidden('You are not assigned to this project');
}

const signToken = (user) =>
  jwt.sign({ sub: user._id.toString(), role: user.role }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });

module.exports = { protect, authorize, accessibleProjectIds, assertProjectAccess, signToken };
