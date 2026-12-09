const { Idea, Review, Implementation, Project, ProjectMember, EMBED } = require('../models');
const { asyncHandler, ApiError } = require('../utils/errors');
const { assertProjectAccess, accessibleProjectIds } = require('../middleware/auth');
const { REVIEW_ACTIONS, STATUS_LABELS } = require('../utils/constants');
const { recordStatus, findIdea } = require('../services/ideaService');
const { notify, notifyAdmins } = require('../services/notificationService');
const { audit } = require('../services/auditService');

const EMPLOYEE_NOTICE = {
  approve: { type: 'idea_approved', title: 'Your idea was approved 🎉' },
  reject: { type: 'idea_rejected', title: 'Decision on your idea' },
  request_revision: { type: 'revision_requested', title: 'Revision requested' },
  park: { type: 'idea_parked', title: 'Your idea was parked' },
  move_to_under_review: { type: 'idea_under_review', title: 'Your idea is under review' },
};

/**
 * POST /api/reviews/:ideaId  { action, comments, revisionItems[] }
 * The only way idea review status changes. Every call writes an immutable Review (audit trail)
 * and a StatusHistory entry. AI scores never trigger decisions.
 */
async function decide(req, res, forcedAction) {
  const action = forcedAction || req.body.action;
  const rule = REVIEW_ACTIONS[action];
  if (!rule) throw ApiError.badRequest(`Unknown action. Use one of: ${Object.keys(REVIEW_ACTIONS).join(', ')}`);
  const idea = await findIdea(req.params.ideaId, { include: [Idea.inc('submittedBy', 'name'), ...EMBED.idea()] });
  if (!idea) throw ApiError.notFound('Idea not found');
  await assertProjectAccess(req.user, idea.project);
  if (String(idea.submittedBy._id) === String(req.user._id)) throw ApiError.forbidden('You cannot review your own idea');
  if (!rule.from.includes(idea.status)) {
    throw ApiError.badRequest(`Cannot ${rule.label.toLowerCase()} an idea that is "${STATUS_LABELS[idea.status]}". Allowed from: ${rule.from.map((s) => STATUS_LABELS[s]).join(', ')}`);
  }
  const comments = String(req.body.comments || '').trim();
  const revisionItems = (req.body.revisionItems || []).map((s) => String(s).trim()).filter(Boolean);
  if (rule.requireComment && comments.length < 5) throw ApiError.badRequest('Please add comments explaining your reasoning (at least 5 characters)');
  if (action === 'request_revision' && !revisionItems.length && comments.length < 15) throw ApiError.badRequest('Specify what the employee needs to improve');

  const previousStatus = idea.status;
  const review = await Review.create({
    idea: idea._id,
    reviewer: req.user._id,
    reviewerName: req.user.name,
    reviewerRole: req.user.role,
    action,
    comments,
    revisionItems,
    previousStatus,
    newStatus: rule.to,
    aiScoreAtDecision: idea.aiScore,
  });
  idea.status = rule.to;
  idea.lastReviewedBy = req.user._id;
  if (['approve', 'reject'].includes(action)) idea.decidedAt = new Date();
  await idea.save();
  await recordStatus(idea, previousStatus, rule.to, req.user, comments ? `${rule.label}: ${comments.slice(0, 200)}` : rule.label);
  await audit(req, `review.${action}`, 'Idea', idea._id, { previousStatus, newStatus: rule.to });

  const n = EMPLOYEE_NOTICE[action];
  await notify(idea.submittedBy._id, {
    type: n.type,
    title: n.title,
    message: `${idea.ideaId} “${idea.title}” — ${rule.label} by ${req.user.name}${revisionItems.length ? `: ${revisionItems.join('; ')}` : ''}`,
    link: `/employee/ideas/${idea._id}`,
    idea: idea._id,
    project: idea.project,
  });

  if (action === 'approve') {
    // Approved ideas enter implementation tracking (Not Started) for the admin to plan.
    const existing = await Implementation.findOne({ where: { ideaId: idea._id } });
    if (!existing) await Implementation.create({ idea: idea._id, status: 'not_started', createdBy: req.user._id });
    await notifyAdmins({ type: 'idea_approved', title: 'Idea approved — plan implementation', message: `${idea.ideaId} “${idea.title}” approved by ${req.user.name}`, link: `/admin/implementation/${idea._id}`, idea: idea._id, project: idea.project }, req.user._id);
  }
  res.status(201).json({ success: true, review, idea });
}

exports.create = asyncHandler((req, res) => decide(req, res));
exports.approve = asyncHandler((req, res) => decide(req, res, 'approve'));
exports.reject = asyncHandler((req, res) => decide(req, res, 'reject'));
exports.requestRevision = asyncHandler((req, res) => decide(req, res, 'request_revision'));
exports.park = asyncHandler((req, res) => decide(req, res, 'park'));
exports.underReview = asyncHandler((req, res) => decide(req, res, 'move_to_under_review'));

// GET /api/reviews/:ideaId/history
exports.history = asyncHandler(async (req, res) => {
  const idea = await findIdea(req.params.ideaId);
  if (!idea) throw ApiError.notFound('Idea not found');
  if (req.user.role === 'employee' && String(idea.submittedBy) !== String(req.user._id)) throw ApiError.forbidden();
  if (req.user.role === 'reviewer') await assertProjectAccess(req.user, idea.project);
  const reviews = await Review.findAll({ where: { ideaId: idea._id }, include: [Review.inc('reviewer', 'name role')], order: [['createdAt', 'ASC']] });
  res.json({ success: true, reviews });
});

// GET /api/reviews/mine — reviewer's own decision history (admin: all, filterable by reviewer)
exports.mine = asyncHandler(async (req, res) => {
  const where = req.user.role === 'admin' ? (req.query.reviewer ? { reviewerId: String(req.query.reviewer) } : {}) : { reviewerId: req.user._id };
  if (req.query.action) where.action = req.query.action;
  if (req.user.role === 'reviewer') {
    const ids = await accessibleProjectIds(req.user);
    const ideas = await Idea.findAll({ where: { projectId: ids }, attributes: ['id'] });
    where.ideaId = ideas.map((i) => i._id);
  }
  const reviews = await Review.findAll({
    where,
    include: [Review.inc('idea', 'ideaId title status project submittedBy aiScore', [Idea.inc('project', 'name'), Idea.inc('submittedBy', 'name')])],
    order: [['createdAt', 'DESC']],
    limit: 300,
  });
  let projectWhere = {};
  if (req.user.role !== 'admin') {
    const mine = await ProjectMember.findAll({ where: { userId: req.user._id, role: 'reviewer' }, attributes: ['projectId'] });
    projectWhere = { id: mine.map((m) => String(m.projectId)) };
  }
  res.json({ success: true, reviews, projects: await Project.findAll({ where: projectWhere, attributes: Project.fields('name') }) });
});
