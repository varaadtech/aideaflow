const { Op, fn, col } = require('sequelize');
const { Project, Idea, User, ProjectMember } = require('../models');
const { asyncHandler, ApiError, validate } = require('../utils/errors');
const { accessibleProjectIds, assertProjectAccess } = require('../middleware/auth');
const { audit } = require('../services/auditService');
const { PENDING_STATUSES, APPROVED_FAMILY } = require('../utils/constants');

async function statsFor(projectIds, extraWhere) {
  const rows = await Idea.findAll({
    where: { projectId: projectIds.map(String), status: { [Op.ne]: 'draft' }, ...(extraWhere || {}) },
    attributes: [[col('project_id'), 'project'], 'status', [fn('COUNT', col('id')), 'n']],
    group: [col('project_id'), col('status')],
    raw: true,
  });
  const out = {};
  for (const r of rows) {
    const k = String(r.project);
    const n = Number(r.n);
    out[k] = out[k] || { total: 0, byStatus: {} };
    out[k].total += n;
    out[k].byStatus[r.status] = n;
  }
  for (const k of Object.keys(out)) {
    const b = out[k].byStatus;
    const sum = (arr) => arr.reduce((s, x) => s + (b[x] || 0), 0);
    Object.assign(out[k], {
      pending: sum(PENDING_STATUSES),
      awaitingAction: b.submitted || 0,
      underReview: b.under_review || 0,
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

const POP = () => [
  Project.inc('owner', 'name email department'),
  Project.inc('employees', 'name email department isActive'),
  Project.inc('reviewers', 'name email department isActive'),
];
const withMembers = (id) => Project.findByPk(id, { include: POP() });

// GET /api/projects?includeArchived=true
exports.list = asyncHandler(async (req, res) => {
  const ids = await accessibleProjectIds(req.user);
  const where = {};
  if (ids) where.id = ids;
  if (req.query.includeArchived !== 'true') where.status = { [Op.ne]: 'archived' };
  const projects = (await Project.findAll({ where, include: POP(), order: [['name', 'ASC']] })).map((p) => p.toJSON());
  const stats = await statsFor(projects.map((p) => p._id));
  const mine = req.user.role === 'employee' ? await statsFor(projects.map((p) => p._id), { submittedById: req.user._id }) : {};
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
  const found = await withMembers(req.params.id);
  if (!found) throw ApiError.notFound('Project not found');
  const p = found.toJSON();
  const stats = await statsFor([p._id]);
  res.json({ success: true, project: { ...p, timelinePct: timelinePct(p), stats: stats[String(p._id)] || { total: 0 } } });
});

// Replaces the project's members for one role. A user holds a single role per project.
async function setMembers(project, role, ids) {
  const next = [...new Set(ids.map(String))];
  await ProjectMember.destroy({ where: { projectId: project._id, role } });
  if (next.length) await ProjectMember.bulkCreate(next.map((userId) => ({ projectId: project._id, userId, role })), { ignoreDuplicates: true });
}

const EDITABLE = ['name', 'code', 'description', 'department', 'owner', 'startDate', 'endDate', 'status', 'strategicGoals', 'color'];

exports.create = asyncHandler(async (req, res) => {
  validate(req.body, { name: { required: true, type: 'string', label: 'Project name' }, code: { required: true, type: 'string', label: 'Project code' } });
  const { employees = [], reviewers = [] } = req.body;
  const values = Object.fromEntries(EDITABLE.filter((k) => req.body[k] !== undefined && req.body[k] !== '').map((k) => [k, req.body[k]]));
  const project = await Project.create({ ...values, strategicGoals: values.strategicGoals || [] });
  await setMembers(project, 'employee', employees);
  await setMembers(project, 'reviewer', reviewers);
  await audit(req, 'project.create', 'Project', project._id, { name: project.name });
  res.status(201).json({ success: true, project: await withMembers(project._id) });
});

exports.update = asyncHandler(async (req, res) => {
  const project = await Project.findByPk(req.params.id);
  if (!project) throw ApiError.notFound('Project not found');
  EDITABLE.forEach((k) => {
    if (req.body[k] !== undefined) project[k] = req.body[k] === '' ? null : req.body[k];
  });
  await project.save();
  if (Array.isArray(req.body.employees)) await setMembers(project, 'employee', req.body.employees);
  if (Array.isArray(req.body.reviewers)) await setMembers(project, 'reviewer', req.body.reviewers);
  await audit(req, 'project.update', 'Project', project._id, { fields: Object.keys(req.body) });
  res.json({ success: true, project: await withMembers(project._id) });
});

exports.archive = asyncHandler(async (req, res) => {
  const project = await Project.findByPk(req.params.id);
  if (!project) throw ApiError.notFound('Project not found');
  project.status = req.body.archived === false ? 'active' : 'archived';
  await project.save();
  await audit(req, project.status === 'archived' ? 'project.archive' : 'project.restore', 'Project', project._id);
  res.json({ success: true, project: await withMembers(project._id) });
});

async function assignRole(req, res, role) {
  const project = await Project.findByPk(req.params.id);
  if (!project) throw ApiError.notFound('Project not found');
  const users = await User.findAll({ where: { id: (req.body.userIds || []).map(String), role }, attributes: ['id'] });
  await setMembers(project, role, users.map((u) => u._id));
  await audit(req, `project.assign_${role}s`, 'Project', project._id, { count: users.length });
  res.json({ success: true, project: await withMembers(project._id) });
}

exports.assignEmployees = asyncHandler((req, res) => assignRole(req, res, 'employee'));
exports.assignReviewers = asyncHandler((req, res) => assignRole(req, res, 'reviewer'));

exports.statsFor = statsFor;
