const { User, Project } = require('../models');
const { asyncHandler, ApiError, validate, escapeRegex } = require('../utils/errors');
const { audit } = require('../services/auditService');
const { ROLES } = require('../utils/constants');
const { withOrgProject, getOrgProject } = require('../services/organizationService');

// Keeps Project.employees/reviewers in sync with a user's assignedProjects
// Employees always keep the company-wide Organization project.
async function syncProjects(user, requested) {
  const projectIds = await withOrgProject(user.role, requested);
  const field = user.role === 'reviewer' ? 'reviewers' : 'employees';
  const other = field === 'reviewers' ? 'employees' : 'reviewers';
  await Project.updateMany({ [field]: user._id, _id: { $nin: projectIds } }, { $pull: { [field]: user._id } });
  await Project.updateMany({ [other]: user._id }, { $pull: { [other]: user._id } });
  if (projectIds.length) await Project.updateMany({ _id: { $in: projectIds } }, { $addToSet: { [field]: user._id } });
  user.assignedProjects = projectIds;
  await user.save();
}

exports.list = asyncHandler(async (req, res) => {
  const { role, department, status, q } = req.query;
  const filter = {};
  if (role) filter.role = role;
  if (department) filter.department = department;
  if (status) filter.isActive = status === 'active';
  if (q) { const rx = new RegExp(escapeRegex(q), 'i'); filter.$or = [{ name: rx }, { email: rx }, { username: rx }]; }
  const users = await User.find(filter).populate('assignedProjects', 'name code').sort({ role: 1, name: 1 });
  res.json({ success: true, users });
});

exports.create = asyncHandler(async (req, res) => {
  validate(req.body, {
    name: { required: true, type: 'string', label: 'Full name' },
    username: { required: true, type: 'string', pattern: /^[a-z0-9._-]{3,40}$/i, patternMessage: 'Username: 3–40 letters, numbers, dots, dashes' },
    email: { required: true, type: 'string', pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, patternMessage: 'Enter a valid email' },
    password: { required: true, type: 'string', minLength: 8, label: 'Password' },
    role: { required: true, enum: ROLES, label: 'Role' },
  });
  const { name, username, email, password, role, department, title, assignedProjects = [], isActive = true } = req.body;
  const user = await User.create({ name, username: username.toLowerCase(), email, password, role, department, title, isActive });
  if (role !== 'admin') await syncProjects(user, assignedProjects);
  await audit(req, 'user.create', 'User', user._id, { role });
  res.status(201).json({ success: true, user: await User.findById(user._id).populate('assignedProjects', 'name code') });
});

exports.update = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw ApiError.notFound('User not found');
  const before = { role: user.role, isActive: user.isActive };
  ['name', 'email', 'department', 'title', 'username', 'permissions'].forEach((k) => {
    if (req.body[k] !== undefined) user[k] = req.body[k];
  });
  if (req.body.role && req.body.role !== user.role) {
    if (!ROLES.includes(req.body.role)) throw ApiError.badRequest('Invalid role');
    if (String(user._id) === String(req.user._id)) throw ApiError.badRequest('You cannot change your own role');
    user.role = req.body.role;
  }
  if (req.body.isActive !== undefined) {
    if (String(user._id) === String(req.user._id) && !req.body.isActive) throw ApiError.badRequest('You cannot deactivate your own account');
    user.isActive = Boolean(req.body.isActive);
  }
  if (req.body.password) {
    if (req.body.password.length < 8) throw ApiError.badRequest('Password must be at least 8 characters');
    user.password = req.body.password;
  }
  await user.save();
  if (Array.isArray(req.body.assignedProjects) || before.role !== user.role) {
    let carried = user.assignedProjects.map(String);
    // Organization membership comes from being an employee, so it doesn't carry over to a new role.
    if (before.role === 'employee' && user.role !== 'employee') {
      const org = await getOrgProject();
      if (org) carried = carried.filter((id) => id !== String(org._id));
    }
    await syncProjects(user, user.role === 'admin' ? [] : req.body.assignedProjects ?? carried);
  }
  await audit(req, 'user.update', 'User', user._id, { before, after: { role: user.role, isActive: user.isActive }, passwordReset: Boolean(req.body.password) });
  res.json({ success: true, user: await User.findById(user._id).populate('assignedProjects', 'name code') });
});

exports.setStatus = asyncHandler(async (req, res) => {
  req.body = { isActive: req.body.isActive };
  return exports.update(req, res);
});

exports.assignRole = asyncHandler(async (req, res) => {
  req.body = { role: req.body.role };
  return exports.update(req, res);
});

exports.assignProjects = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw ApiError.notFound('User not found');
  if (user.role === 'admin') throw ApiError.badRequest('Admins have organisation-wide access; project assignment is not needed');
  await syncProjects(user, req.body.projectIds || []);
  await audit(req, 'user.assign_projects', 'User', user._id, { projectIds: req.body.projectIds });
  res.json({ success: true, user: await User.findById(user._id).populate('assignedProjects', 'name code') });
});
