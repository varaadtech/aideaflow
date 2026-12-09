const { Idea, Implementation, ImplementationUpdate, ImplementationBlocker, Milestone, ImpactMetric, AIAnalysis, User, EMBED } = require('../models');
const { order } = require('../models/base');
const { asyncHandler, ApiError, isId } = require('../utils/errors');
const { recordStatus, latestAnalysis } = require('../services/ideaService');
const { notify, notifyAdmins } = require('../services/notificationService');
const { audit } = require('../services/auditService');
const ai = require('../services/ai');
const { IMPLEMENTATION_STATUSES, APPROVED_FAMILY } = require('../utils/constants');

const IMPL_LABEL = { not_started: 'Not Started', planning: 'Planning', in_progress: 'In Progress', on_hold: 'On Hold', completed: 'Completed', cancelled: 'Cancelled' };

async function loadImpl(id) {
  const impl = await Implementation.findByPk(String(id), { include: EMBED.implementation() });
  if (!impl) throw ApiError.notFound('Implementation not found');
  return impl;
}

// Admin, or the assigned implementation owner, may update execution details
function assertCanManage(user, impl) {
  if (user.role === 'admin') return;
  if (impl.owner && String(impl.owner) === String(user._id)) return;
  throw ApiError.forbidden('Only admins or the implementation owner can update this implementation');
}

/** Bumps updatedAt (child rows such as updates/blockers live in their own tables). */
async function touch(impl) {
  impl.changed('updatedAt', true);
  await impl.save();
}

async function bundle(implOrId) {
  const impl = await Implementation.findByPk(String(implOrId._id || implOrId), {
    include: [
      Implementation.inc('owner', 'name email department'),
      Implementation.inc('idea', null, [Idea.inc('project', 'name code'), Idea.inc('submittedBy', 'name department'), ...EMBED.idea()]),
      ...EMBED.implementation(),
    ],
  });
  const [milestones, metrics, evaluation, lastImpact] = await Promise.all([
    Milestone.findAll({ where: { implementationId: impl._id }, order: order({ order: 1, dueDate: 1 }) }),
    ImpactMetric.findAll({ where: { implementationId: impl._id }, order: order({ createdAt: 1 }) }),
    latestAnalysis(impl.idea._id, 'evaluation'),
    AIAnalysis.findOne({ where: { implementationId: impl._id, type: 'impact' }, order: [['createdAt', 'DESC']] }),
  ]);
  return { ...impl.toObject(), milestones, metrics, evaluation: evaluation?.result || null, impact: ai.impact.computeImpact({ implementation: impl, milestones, metrics, evaluation: evaluation?.result }), impactNarrative: lastImpact?.result?.narrative || null };
}

async function syncIdeaStatus(impl, user) {
  const idea = await Idea.findByPk(impl.idea);
  if (!idea) return;
  const target = ['planning', 'in_progress', 'on_hold'].includes(impl.status) ? 'in_implementation' : impl.status === 'completed' ? 'implemented' : 'approved';
  if (idea.status !== target && APPROVED_FAMILY.includes(idea.status)) {
    const from = idea.status;
    idea.status = target;
    await idea.save();
    await recordStatus(idea, from, target, user, `Implementation status: ${IMPL_LABEL[impl.status]}`);
  }
  return idea;
}

async function recomputeProgress(impl) {
  const ms = await Milestone.findAll({ where: { implementationId: impl._id } });
  if (ms.length && impl.status !== 'completed') {
    impl.progress = Math.round((ms.filter((m) => m.status === 'completed').length / ms.length) * 100);
    await impl.save();
  }
}

// GET /api/implementations — every approved idea and its implementation record
exports.list = asyncHandler(async (req, res) => {
  const where = req.user.role === 'admin' ? {} : { ownerId: req.user._id };
  if (req.query.status) where.status = req.query.status;
  const impls = await Implementation.findAll({
    where,
    include: [
      Implementation.inc('owner', 'name'),
      Implementation.inc('idea', 'ideaId title status department project submittedBy aiScore', [Idea.inc('project', 'name'), Idea.inc('submittedBy', 'name')]),
      ...EMBED.implementation(),
    ],
    order: order({ updatedAt: -1 }),
  });
  const ids = impls.map((i) => i._id);
  const [ms, metrics] = ids.length
    ? await Promise.all([Milestone.findAll({ where: { implementationId: ids } }), ImpactMetric.findAll({ where: { implementationId: ids } })])
    : [[], []];
  const rows = impls.filter((i) => i.idea).map((i) => {
    const m = ms.filter((x) => String(x.implementation) === String(i._id));
    const mt = metrics.filter((x) => String(x.implementation) === String(i._id));
    const calc = ai.impact.computeImpact({ implementation: i, milestones: m, metrics: mt });
    return { ...i.toObject(), milestoneProgress: calc.milestoneProgress, totals: calc.totals, scheduleStatus: calc.scheduleStatus, openBlockers: i.blockers.filter((b) => !b.resolved).length };
  });
  res.json({ success: true, implementations: rows, owners: await User.findAll({ where: { isActive: true }, attributes: User.fields('name role department'), order: [['name', 'ASC']] }) });
});

// GET /api/implementations/idea/:ideaId
exports.getByIdea = asyncHandler(async (req, res) => {
  const idea = await Idea.findByPk(req.params.ideaId, { include: EMBED.idea() });
  if (!idea) throw ApiError.notFound('Idea not found');
  const impl = await Implementation.findOne({ where: { ideaId: idea._id } });
  if (!impl) return res.json({ success: true, implementation: null, idea });
  if (req.user.role !== 'admin' && String(impl.owner) !== String(req.user._id) && String(idea.submittedBy) !== String(req.user._id)) throw ApiError.forbidden();
  res.json({ success: true, implementation: await bundle(impl) });
});

// POST /api/implementations/idea/:ideaId — create plan (admin)
exports.create = asyncHandler(async (req, res) => {
  const idea = await Idea.findByPk(req.params.ideaId);
  if (!idea) throw ApiError.notFound('Idea not found');
  if (!APPROVED_FAMILY.includes(idea.status)) throw ApiError.badRequest('Only approved ideas can be implemented');
  let impl = await Implementation.findOne({ where: { ideaId: idea._id } });
  if (!impl) impl = Implementation.build({ idea: idea._id, createdBy: req.user._id });
  ['owner', 'startDate', 'targetDate', 'status'].forEach((k) => req.body[k] !== undefined && (impl[k] = req.body[k] || null));
  if (!impl.status) impl.status = 'planning';
  await impl.save();
  await syncIdeaStatus(impl, req.user);
  await audit(req, 'implementation.create', 'Implementation', impl._id, { idea: idea.ideaId });
  res.status(201).json({ success: true, implementation: await bundle(impl) });
});

// PUT /api/implementations/:id
exports.update = asyncHandler(async (req, res) => {
  const impl = await loadImpl(req.params.id);
  assertCanManage(req.user, impl);
  const before = { status: impl.status, owner: String(impl.owner || ''), progress: impl.progress };
  if (req.body.owner !== undefined && req.user.role !== 'admin') throw ApiError.forbidden('Only admins can assign the owner');
  if (req.body.status && !IMPLEMENTATION_STATUSES.includes(req.body.status)) throw ApiError.badRequest('Invalid implementation status');
  ['owner', 'status', 'startDate', 'targetDate', 'completionDetails'].forEach((k) => req.body[k] !== undefined && (impl[k] = req.body[k] === '' ? (k === 'completionDetails' ? '' : null) : req.body[k]));
  if (req.body.progress !== undefined) impl.progress = Math.max(0, Math.min(100, Number(req.body.progress) || 0));
  if (impl.status === 'completed') {
    impl.progress = 100;
    impl.completedDate = impl.completedDate || new Date();
  } else impl.completedDate = null;
  if (impl.status === 'in_progress' && !impl.startDate) impl.startDate = new Date();
  await impl.save();
  const idea = await syncIdeaStatus(impl, req.user);
  await audit(req, 'implementation.update', 'Implementation', impl._id, { before, after: { status: impl.status, owner: String(impl.owner || ''), progress: impl.progress } });

  if (idea) {
    if (before.status !== impl.status) {
      await notify(idea.submittedBy, { type: 'implementation_update', title: 'Implementation status updated', message: `${idea.ideaId} is now “${IMPL_LABEL[impl.status]}”`, link: `/employee/ideas/${idea._id}`, idea: idea._id, project: idea.project });
      if (impl.status === 'on_hold') await notifyAdmins({ type: 'implementation_delayed', title: 'Implementation on hold', message: `${idea.ideaId} “${idea.title}” was put on hold`, link: `/admin/implementation/${idea._id}`, idea: idea._id }, req.user._id);
    }
    if (req.body.owner && before.owner !== String(req.body.owner)) {
      await notify(req.body.owner, { type: 'implementation_owner', title: 'You are the implementation owner', message: `${idea.ideaId} “${idea.title}”`, link: `/admin/implementation/${idea._id}`, idea: idea._id });
    }
  }
  res.json({ success: true, implementation: await bundle(impl) });
});

// Milestones
exports.addMilestone = asyncHandler(async (req, res) => {
  const impl = await loadImpl(req.params.id);
  assertCanManage(req.user, impl);
  if (!req.body.title || !req.body.title.trim()) throw ApiError.badRequest('Milestone title is required');
  const count = await Milestone.count({ where: { implementationId: impl._id } });
  await Milestone.create({ implementation: impl._id, title: req.body.title.trim(), description: req.body.description || '', dueDate: req.body.dueDate || null, status: req.body.status || 'pending', order: count });
  await recomputeProgress(impl);
  await audit(req, 'implementation.milestone_add', 'Implementation', impl._id, { title: req.body.title });
  res.status(201).json({ success: true, implementation: await bundle(impl) });
});

exports.updateMilestone = asyncHandler(async (req, res) => {
  const ms = await Milestone.findByPk(req.params.mid);
  if (!ms) throw ApiError.notFound('Milestone not found');
  const impl = await loadImpl(ms.implementation);
  assertCanManage(req.user, impl);
  const prev = ms.status;
  ['title', 'description', 'dueDate', 'status'].forEach((k) => req.body[k] !== undefined && (ms[k] = req.body[k] === '' ? (k === 'description' ? '' : null) : req.body[k]));
  ms.completedAt = ms.status === 'completed' ? ms.completedAt || new Date() : null;
  await ms.save();
  await recomputeProgress(impl);
  if (prev !== ms.status) {
    const idea = await Idea.findByPk(impl.idea);
    await notify(idea.submittedBy, { type: 'milestone_updated', title: 'Implementation milestone updated', message: `${idea.ideaId}: “${ms.title}” is now ${ms.status.replace('_', ' ')}`, link: `/employee/ideas/${idea._id}`, idea: idea._id });
    if (ms.status === 'completed') await notifyAdmins({ type: 'milestone_completed', title: 'Milestone completed', message: `${idea.ideaId}: “${ms.title}”`, link: `/admin/implementation/${idea._id}`, idea: idea._id }, req.user._id);
    if (ms.status === 'delayed') await notifyAdmins({ type: 'implementation_delayed', title: 'Implementation delayed', message: `${idea.ideaId}: milestone “${ms.title}” is delayed`, link: `/admin/implementation/${idea._id}`, idea: idea._id }, req.user._id);
  }
  await audit(req, 'implementation.milestone_update', 'Implementation', impl._id, { milestone: ms._id, status: ms.status });
  res.json({ success: true, implementation: await bundle(impl) });
});

exports.deleteMilestone = asyncHandler(async (req, res) => {
  const ms = await Milestone.findByPk(req.params.mid);
  if (!ms) throw ApiError.notFound('Milestone not found');
  const impl = await loadImpl(ms.implementation);
  assertCanManage(req.user, impl);
  await ms.destroy();
  await recomputeProgress(impl);
  await audit(req, 'implementation.milestone_delete', 'Implementation', impl._id, { title: ms.title });
  res.json({ success: true, implementation: await bundle(impl) });
});

// Updates (comments) and blockers
exports.addUpdate = asyncHandler(async (req, res) => {
  const impl = await loadImpl(req.params.id);
  assertCanManage(req.user, impl);
  if (!req.body.body || !req.body.body.trim()) throw ApiError.badRequest('Update text is required');
  await ImplementationUpdate.create({ implementationId: impl._id, author: req.user._id, authorName: req.user.name, body: req.body.body.trim() });
  await touch(impl);
  res.status(201).json({ success: true, implementation: await bundle(impl) });
});

exports.addBlocker = asyncHandler(async (req, res) => {
  const impl = await loadImpl(req.params.id);
  assertCanManage(req.user, impl);
  if (!req.body.description || !req.body.description.trim()) throw ApiError.badRequest('Blocker description is required');
  await ImplementationBlocker.create({ implementationId: impl._id, description: req.body.description.trim(), raisedBy: req.user._id, raisedByName: req.user.name });
  await touch(impl);
  const idea = await Idea.findByPk(impl.idea);
  await notifyAdmins({ type: 'implementation_blocker', title: 'Implementation blocker recorded', message: `${idea.ideaId}: ${req.body.description.slice(0, 120)}`, link: `/admin/implementation/${idea._id}`, idea: idea._id }, req.user._id);
  await audit(req, 'implementation.blocker_add', 'Implementation', impl._id);
  res.status(201).json({ success: true, implementation: await bundle(impl) });
});

exports.updateBlocker = asyncHandler(async (req, res) => {
  const impl = await loadImpl(req.params.id);
  assertCanManage(req.user, impl);
  const b = isId(req.params.bid) ? await ImplementationBlocker.findOne({ where: { id: req.params.bid, implementationId: impl._id } }) : null;
  if (!b) throw ApiError.notFound('Blocker not found');
  b.resolved = Boolean(req.body.resolved);
  b.resolvedAt = b.resolved ? new Date() : null;
  await b.save();
  await touch(impl);
  await audit(req, 'implementation.blocker_update', 'Implementation', impl._id, { resolved: b.resolved });
  res.json({ success: true, implementation: await bundle(impl) });
});

// Impact metrics — planned (target) vs actual (measured). Only admins can verify.
const METRIC_KEYS = ['cost_savings', 'hours_saved', 'productivity', 'error_reduction', 'efficiency', 'roi', 'custom'];
const numOrNull = (v) => (v === '' || v === null || v === undefined ? null : Number(v));

exports.addMetric = asyncHandler(async (req, res) => {
  const impl = await loadImpl(req.params.id);
  assertCanManage(req.user, impl);
  if (!METRIC_KEYS.includes(req.body.key)) throw ApiError.badRequest('Invalid metric type');
  if (!req.body.label) throw ApiError.badRequest('Metric label is required');
  await ImpactMetric.create({
    implementation: impl._id,
    idea: impl.idea,
    key: req.body.key,
    label: req.body.label,
    unit: req.body.unit || '',
    planned: numOrNull(req.body.planned),
    actual: numOrNull(req.body.actual),
    verified: req.user.role === 'admin' ? Boolean(req.body.verified) && numOrNull(req.body.actual) !== null : false,
    notes: req.body.notes,
    recordedBy: req.user._id,
    measuredAt: numOrNull(req.body.actual) !== null ? new Date() : null,
  });
  await audit(req, 'implementation.metric_add', 'Implementation', impl._id, { key: req.body.key });
  res.status(201).json({ success: true, implementation: await bundle(impl) });
});

exports.updateMetric = asyncHandler(async (req, res) => {
  const m = await ImpactMetric.findByPk(req.params.mid);
  if (!m) throw ApiError.notFound('Metric not found');
  const impl = await loadImpl(m.implementation);
  assertCanManage(req.user, impl);
  const before = { planned: m.planned, actual: m.actual, verified: m.verified };
  ['label', 'unit', 'notes'].forEach((k) => req.body[k] !== undefined && (m[k] = req.body[k]));
  if (req.body.planned !== undefined) m.planned = numOrNull(req.body.planned);
  if (req.body.actual !== undefined) {
    m.actual = numOrNull(req.body.actual);
    m.measuredAt = new Date();
    if (before.actual !== m.actual) m.verified = false; // a changed result must be re-verified
  }
  if (req.body.verified !== undefined) {
    if (req.user.role !== 'admin') throw ApiError.forbidden('Only admins can verify realized impact');
    if (req.body.verified && m.actual === null) throw ApiError.badRequest('Record an actual value before verifying');
    m.verified = Boolean(req.body.verified);
  }
  m.recordedBy = req.user._id;
  await m.save();
  await audit(req, 'implementation.metric_update', 'Implementation', impl._id, { metric: m._id, before, after: { planned: m.planned, actual: m.actual, verified: m.verified } });
  res.json({ success: true, implementation: await bundle(impl) });
});

exports.deleteMetric = asyncHandler(async (req, res) => {
  const m = await ImpactMetric.findByPk(req.params.mid);
  if (!m) throw ApiError.notFound('Metric not found');
  const impl = await loadImpl(m.implementation);
  if (req.user.role !== 'admin') throw ApiError.forbidden();
  await m.destroy();
  await audit(req, 'implementation.metric_delete', 'Implementation', impl._id, { label: m.label });
  res.json({ success: true, implementation: await bundle(impl) });
});

// POST /api/implementations/:id/impact-analysis — AI Service 5
exports.impactAnalysis = asyncHandler(async (req, res) => {
  const impl = await loadImpl(req.params.id);
  assertCanManage(req.user, impl);
  const idea = await Idea.findByPk(impl.idea);
  const [milestones, metrics, evaluation] = await Promise.all([
    Milestone.findAll({ where: { implementationId: impl._id }, order: order({ order: 1, dueDate: 1 }) }),
    ImpactMetric.findAll({ where: { implementationId: impl._id }, order: order({ createdAt: 1 }) }),
    latestAnalysis(idea._id, 'evaluation'),
  ]);
  const result = await ai.impact.analyzeImpact({ implementation: impl, milestones, metrics, evaluation: evaluation?.result }, idea);
  await AIAnalysis.create({ idea: idea._id, implementation: impl._id, type: 'impact', provider: result.narrative.provider, model: result.narrative.model, fallbackReason: result.narrative.fallbackReason, result, requestedBy: req.user._id });
  res.json({ success: true, ...result });
});
