const { Project, Idea, User } = require('../models');
const { asyncHandler, ApiError, validate } = require('../utils/errors');
const { accessibleProjectIds, assertProjectAccess } = require('../middleware/auth');
const { audit } = require('../services/auditService');
const { PENDING_STATUSES, APPROVED_FAMILY } = require('../utils/constants');
const MANDATORY_MSG = 'Organization is the mandatory company-wide project: every employee is a member, and it cannot be archived';

async function statsFor(projectIds, userFilter) {
  const match = { project: { $in: projectIds }, status: { $ne: 'draft' }, ...(userFilter || {}) };
  const rows = await Idea.aggregate([{ $match: match }, { $group: { _id: { project: '$project', status: '$status' }, n: { $sum: 1 }, score: { $avg: '$aiScore' } } }]);
  const out = {};
  for (const r of rows) {
    const k = String(r._id.project);
    out[k] = out[k] || { total: 0, byStatus: {} };
    out[k].total += r.n;
    out[k].byStatus[r._id.status] = r.n;
  }
  for (const k of Object.keys(out)) {
    const b = out[k].byStatus;
    const sum = (arr) => arr.reduce((s, x) => s + (b[x] || 0), 0);
    Object.assign(out[k], {
      pending: sum(PENDING_STATUSES),
      awaitingAction: b.submitted || 0,
      approved: sum(APPROVED_FAMILY),
      rejected: b.rejected || 0,
      needsRevision: b.needs_revision || 0,
      parked: b.parked || 0,
      implemented: b.implemented || 0,
      inImplementation: b.in_implementation || 0,
    });
  }
  return out;
}

function timelinePct(p) {
  if (!p.startDate || !p.endDate) return null;
  const s = new Date(p.startDate).getTime();
  const e = new Date(p.endDate).getTime();
  return Math.max(0, Math.min(100, Math.round(((Date.now() - s) / (e - s)) * 100)));
}

const POP = [
  { path: 'owner', select: 'name email department' },
  { path: 'employees', select: 'name email department isActive' },
  { path: 'reviewers', select: 'name email department isActive' },
];

// GET /api/projects?includeArchived=true&mine=true
exports.list = asyncHandler(async (req, res) => {
  const ids = await accessibleProjectIds(req.user);
  const filter = {};
  if (ids) filter._id = { $in: ids };
  if (req.query.includeArchived !== 'true') filter.status = { $ne: 'archived' };
  const projects = await Project.find(filter).populate(POP).sort({ organizationWide: -1, name: 1 }).lean();
  const stats = await statsFor(projects.map((p) => p._id));
  const mine = req.user.role === 'employee' ? await statsFor(projects.map((p) => p._id), { submittedBy: req.user._id }) : {};
  res.json({
    success: true,
    projects: projects.map((p) => ({
      ...p,
      timelinePct: timelinePct(p),
      stats: stats[String(p._id)] || { total: 0, pending: 0, approved: 0, rejected: 0, needsRevision: 0, parked: 0, awaitingAction: 0, implemented: 0, byStatus: {} },
      myStats: mine[String(p._id)] || null,
    })),
  });
});

exports.get = asyncHandler(async (req, res) => {
  await assertProjectAccess(req.user, req.params.id);
  const p = await Project.findById(req.params.id).populate(POP).lean();
  if (!p) throw ApiError.notFound('Project not found');
  const stats = await statsFor([p._id]);
  res.json({ success: true, project: { ...p, timelinePct: timelinePct(p), stats: stats[String(p._id)] || { total: 0 } } });
});

async function setMembers(project, field, requested) {
  // Every employee is always a member of the Organization project.
  const ids = project.organizationWide && field === 'employees' ? (await User.find({ role: 'employee' }).select('_id')).map((u) => u._id) : requested;
  const prev = project[field].map(String);
  const next = [...new Set(ids.map(String))];
  project[field] = next;
  await project.save();
  const removed = prev.filter((x) => !next.includes(x));
  const added = next.filter((x) => !prev.includes(x));
  if (removed.length) await User.updateMany({ _id: { $in: removed } }, { $pull: { assignedProjects: project._id } });
  if (added.length) await User.updateMany({ _id: { $in: added } }, { $addToSet: { assignedProjects: project._id } });
}

exports.create = asyncHandler(async (req, res) => {
  validate(req.body, { name: { required: true, type: 'string', label: 'Project name' }, code: { required: true, type: 'string', label: 'Project code' } });
  const { employees = [], reviewers = [], organizationWide, ...rest } = req.body; // only one Organization project exists
  const project = await Project.create({ ...rest, employees: [], reviewers: [], strategicGoals: rest.strategicGoals || [] });
  await setMembers(project, 'employees', employees);
  await setMembers(project, 'reviewers', reviewers);
  await audit(req, 'project.create', 'Project', project._id, { name: project.name });
  res.status(201).json({ success: true, project: await Project.findById(project._id).populate(POP) });
});

exports.update = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.id);
  if (!project) throw ApiError.notFound('Project not found');
  if (project.organizationWide && req.body.status === 'archived') throw ApiError.badRequest(MANDATORY_MSG);
  ['name', 'code', 'description', 'department', 'owner', 'startDate', 'endDate', 'status', 'strategicGoals', 'color'].forEach((k) => {
    if (req.body[k] !== undefined) project[k] = req.body[k] === '' ? undefined : req.body[k];
  });
  await project.save();
  if (Array.isArray(req.body.employees)) await setMembers(project, 'employees', req.body.employees);
  if (Array.isArray(req.body.reviewers)) await setMembers(project, 'reviewers', req.body.reviewers);
  await audit(req, 'project.update', 'Project', project._id, { fields: Object.keys(req.body) });
  res.json({ success: true, project: await Project.findById(project._id).populate(POP) });
});

exports.archive = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.id);
  if (!project) throw ApiError.notFound('Project not found');
  if (project.organizationWide && req.body.archived !== false) throw ApiError.badRequest(MANDATORY_MSG);
  project.status = req.body.archived === false ? 'active' : 'archived';
  await project.save();
  await audit(req, project.status === 'archived' ? 'project.archive' : 'project.restore', 'Project', project._id);
  res.json({ success: true, project });
});

exports.assignEmployees = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.id);
  if (!project) throw ApiError.notFound('Project not found');
  const users = await User.find({ _id: { $in: req.body.userIds || [] }, role: 'employee' }).select('_id');
  await setMembers(project, 'employees', users.map((u) => u._id));
  await audit(req, 'project.assign_employees', 'Project', project._id, { count: users.length });
  res.json({ success: true, project: await Project.findById(project._id).populate(POP) });
});

exports.assignReviewers = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.id);
  if (!project) throw ApiError.notFound('Project not found');
  const users = await User.find({ _id: { $in: req.body.userIds || [] }, role: 'reviewer' }).select('_id');
  await setMembers(project, 'reviewers', users.map((u) => u._id));
  await audit(req, 'project.assign_reviewers', 'Project', project._id, { count: users.length });
  res.json({ success: true, project: await Project.findById(project._id).populate(POP) });
});

exports.statsFor = statsFor;
