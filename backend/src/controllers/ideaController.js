const { Op, fn, col } = require('sequelize');
const {
  Idea, IdeaLink, MergeProposal, Project, ProjectMember, AIAnalysis, DuplicateRelationship, Review, Comment, StatusHistory, Implementation, Milestone, ImpactMetric, EMBED,
} = require('../models');
const { order } = require('../models/base');
const { asyncHandler, ApiError, validate, escapeLike, isId } = require('../utils/errors');
const { accessibleProjectIds, assertProjectAccess } = require('../middleware/auth');
const ideaService = require('../services/ideaService');
const ai = require('../services/ai');
const { ideaText } = require('../services/ai/embeddingService');
const { notifyProjectReviewers } = require('../services/notificationService');
const { audit } = require('../services/auditService');
const { PENDING_STATUSES } = require('../utils/constants');

const EDITABLE = ['title', 'department', 'problemStatement', 'proposedSolution', 'expectedImpact', 'estimatedCost', 'expectedTimeSavings', 'supportingExplanation', 'attachments'];

function pick(body) {
  const o = {};
  EDITABLE.forEach((k) => {
    if (body[k] !== undefined) o[k] = body[k];
  });
  if (o.estimatedCost === '' || o.estimatedCost === null) o.estimatedCost = null;
  else if (o.estimatedCost !== undefined) o.estimatedCost = Number(o.estimatedCost);
  return o;
}

async function canView(user, idea) {
  if (user.role === 'admin') return true;
  if (String(idea.submittedBy._id || idea.submittedBy) === String(user._id)) return true;
  const ids = await accessibleProjectIds(user);
  return ids.includes(String(idea.project._id || idea.project));
}

/** Loads an idea by UUID or code (IDEA-001) with its linked ideas / merge proposals, and checks access. */
async function loadIdea(req, include = EMBED.idea()) {
  const idea = await ideaService.findIdea(req.params.id, { include });
  if (!idea) throw ApiError.notFound('Idea not found');
  if (!(await canView(req.user, idea))) throw ApiError.forbidden('You do not have access to this idea');
  return idea;
}

const reloadIdea = (id) => Idea.findByPk(id, { include: EMBED.idea() });

// Builds the role-aware WHERE clause for idea lists
async function scopedWhere(user, q) {
  const w = {};
  let projectIds = null; // null = no project restriction
  if (user.role === 'employee') w.submittedById = user._id;
  else if (user.role === 'reviewer') {
    projectIds = await accessibleProjectIds(user);
    w.status = { [Op.ne]: 'draft' };
  }
  if (q.project) {
    if (projectIds && !projectIds.includes(String(q.project))) throw ApiError.forbidden('You are not assigned to this project');
    projectIds = [String(q.project)];
  }
  if (q.status === 'pending') w.status = { [Op.in]: PENDING_STATUSES };
  else if (q.status && q.status !== 'all') w.status = q.status;
  if (q.department) w.department = q.department;
  if (q.employee && user.role !== 'employee') w.submittedById = q.employee;
  if (q.from || q.to) {
    w.submittedAt = {};
    if (q.from) w.submittedAt[Op.gte] = new Date(q.from);
    if (q.to) w.submittedAt[Op.lte] = new Date(`${q.to}T23:59:59`);
  }
  if (q.minScore || q.maxScore) {
    w.aiScore = {};
    if (q.minScore) w.aiScore[Op.gte] = Number(q.minScore);
    if (q.maxScore) w.aiScore[Op.lte] = Number(q.maxScore);
  }
  if (q.reviewer) {
    const allowed = (await ProjectMember.findAll({ where: { userId: String(q.reviewer), role: 'reviewer' }, attributes: ['projectId'] })).map((m) => String(m.projectId));
    projectIds = projectIds ? projectIds.filter((x) => allowed.includes(x)) : allowed;
  }
  if (projectIds) w.projectId = projectIds;
  if (q.implStatus) {
    const impls = await Implementation.findAll({ where: { status: q.implStatus }, attributes: ['id', 'ideaId'] });
    w.id = impls.map((i) => String(i.ideaId));
  }
  if (q.q) {
    const like = { [Op.iLike]: `%${escapeLike(q.q)}%` };
    w[Op.or] = [{ title: like }, { ideaId: like }, { problemStatement: like }, { proposedSolution: like }];
  }
  return w;
}

/** { ideaId: count } for a model with an idea_id column. */
async function countByIdea(Model, ids) {
  if (!ids.length) return {};
  const rows = await Model.findAll({ where: { ideaId: ids }, attributes: [[col('idea_id'), 'idea'], [fn('COUNT', col('id')), 'n']], group: [col('idea_id')], raw: true });
  return Object.fromEntries(rows.map((r) => [String(r.idea), Number(r.n)]));
}

async function decorate(ideas) {
  const ids = ideas.map((i) => i._id);
  const [cm, impls, rv] = await Promise.all([
    countByIdea(Comment, ids),
    ids.length ? Implementation.findAll({ where: { ideaId: ids }, attributes: Implementation.fields('idea status progress owner'), include: [Implementation.inc('owner', 'name')] }) : [],
    countByIdea(Review, ids),
  ]);
  const im = Object.fromEntries(impls.map((i) => [String(i.idea), i]));
  return ideas.map((i) => {
    const o = i.toObject ? i.toObject() : i;
    return { ...o, commentsCount: (cm[String(o._id)] || 0) + (rv[String(o._id)] || 0), reviewCount: rv[String(o._id)] || 0, implementation: im[String(o._id)] || null };
  });
}

// GET /api/ideas
exports.list = asyncHandler(async (req, res) => {
  const where = await scopedWhere(req.user, req.query);
  const sortMap = { newest: { submittedAt: -1, createdAt: -1 }, oldest: { submittedAt: 1, createdAt: 1 }, score: { aiScore: -1 }, updated: { updatedAt: -1 } };
  const ideas = await Idea.findAll({
    where,
    include: [Idea.inc('project', 'name code'), Idea.inc('submittedBy', 'name department'), Idea.inc('lastReviewedBy', 'name'), ...EMBED.idea()],
    order: order(sortMap[req.query.sort] || sortMap.newest),
    limit: Math.min(Number(req.query.limit) || 500, 1000),
  });
  res.json({ success: true, ideas: await decorate(ideas) });
});

// GET /api/ideas/search?q=
exports.search = asyncHandler(async (req, res) => {
  if (!req.query.q || req.query.q.trim().length < 2) return res.json({ success: true, ideas: [] });
  const where = await scopedWhere(req.user, { q: req.query.q.trim() });
  const ideas = await Idea.findAll({ where, attributes: Idea.fields('ideaId title status project aiScore'), include: [Idea.inc('project', 'name')], order: order({ createdAt: 1 }), limit: 10 });
  res.json({ success: true, ideas });
});

const relatedInclude = (as) => DuplicateRelationship.inc(as, 'ideaId title status department project submittedBy', [Idea.inc('project', 'name'), Idea.inc('submittedBy', 'name')]);

// GET /api/ideas/:id — full bundle for the details / review workspace
exports.get = asyncHandler(async (req, res) => {
  const idea = await loadIdea(req, [
    Idea.inc('project', 'name code department strategicGoals'),
    Idea.inc('submittedBy', 'name email department title'),
    ...EMBED.idea(true),
  ]);
  const [evaluation, suggestions, reviewAssist, outgoing, incoming, reviews, comments, history, implementation] = await Promise.all([
    ideaService.latestAnalysis(idea._id, 'evaluation'),
    ideaService.latestAnalysis(idea._id, 'suggestions'),
    req.user.role === 'employee' ? null : ideaService.latestAnalysis(idea._id, 'review_assist'),
    DuplicateRelationship.findAll({ where: { ideaId: idea._id, status: { [Op.ne]: 'dismissed' } }, include: [relatedInclude('relatedIdea')], order: [['similarity', 'DESC']] }),
    DuplicateRelationship.findAll({ where: { relatedIdeaId: idea._id, status: { [Op.ne]: 'dismissed' } }, include: [relatedInclude('idea')], order: [['similarity', 'DESC']] }),
    Review.findAll({ where: { ideaId: idea._id }, include: [Review.inc('reviewer', 'name role')], order: [['createdAt', 'ASC']] }),
    Comment.findAll({ where: { ideaId: idea._id }, include: [Comment.inc('author', 'name role department')], order: [['createdAt', 'ASC']] }),
    StatusHistory.findAll({ where: { ideaId: idea._id }, order: [['createdAt', 'ASC']] }),
    Implementation.findOne({ where: { ideaId: idea._id }, include: [Implementation.inc('owner', 'name email department'), ...EMBED.implementation()] }),
  ]);
  let impl = null;
  if (implementation) {
    const [milestones, metrics] = await Promise.all([
      Milestone.findAll({ where: { implementationId: implementation._id }, order: order({ order: 1, dueDate: 1 }) }),
      ImpactMetric.findAll({ where: { implementationId: implementation._id }, order: order({ createdAt: 1 }) }),
    ]);
    impl = { ...implementation.toObject(), milestones, metrics, impact: ai.impact.computeImpact({ implementation, milestones, metrics, evaluation: evaluation?.result }) };
  }
  const related = [
    ...outgoing.filter((d) => d.relatedIdea).map((d) => ({ ...d.toObject(), other: d.relatedIdea, direction: 'outgoing' })),
    ...incoming.filter((d) => d.idea).map((d) => ({ ...d.toObject(), other: d.idea, direction: 'incoming' })),
  ];
  const seen = new Set();
  const relatedUnique = related.sort((a, b) => b.similarity - a.similarity).filter((r) => (seen.has(String(r.other._id)) ? false : seen.add(String(r.other._id))));
  res.json({ success: true, idea, evaluation, suggestions, reviewAssist, related: relatedUnique, reviews, comments, history, implementation: impl });
});

// POST /api/ideas — create a draft or submit directly ({ submit: true })
exports.create = asyncHandler(async (req, res) => {
  if (req.user.role !== 'employee' && req.user.role !== 'admin') throw ApiError.forbidden('Only employees can submit ideas');
  validate(req.body, {
    title: { required: true, type: 'string', minLength: 5, maxLength: 160, label: 'Idea title' },
    project: { required: true, label: 'Project' },
    department: { required: true, type: 'string', label: 'Department' },
  });
  if (req.body.submit) {
    validate(req.body, {
      problemStatement: { required: true, minLength: 15, label: 'Problem statement' },
      proposedSolution: { required: true, minLength: 15, label: 'Proposed solution' },
      expectedImpact: { required: true, minLength: 5, label: 'Expected business impact' },
    });
  }
  await assertProjectAccess(req.user, req.body.project);
  const idea = await Idea.create({ ...pick(req.body), project: req.body.project, submittedBy: req.user._id, ideaId: await ideaService.nextIdeaId(), status: 'draft' });
  await ideaService.recordStatus(idea, null, 'draft', req.user, 'Draft created');
  await audit(req, 'idea.create', 'Idea', idea._id, { ideaId: idea.ideaId });
  let analysis = null;
  if (req.body.submit) {
    analysis = await ideaService.submitIdea(idea, req.user);
    // Optional actions chosen in the AI assistant before submitting
    for (const rid of req.body.linkTo || []) await linkIdeas(idea, rid, req.user);
    for (const rid of req.body.mergeWith || []) await proposeMerge(idea, rid, req.user, req.body.mergeNote);
  }
  res.status(201).json({ success: true, idea: await reloadIdea(idea._id), aiScore: analysis?.evaluation?.data?.weightedScore ?? null });
});

// PUT /api/ideas/:id — edit draft / revise; { submit: true } submits or resubmits
exports.update = asyncHandler(async (req, res) => {
  const idea = await loadIdea(req);
  const owner = String(idea.submittedBy) === String(req.user._id);
  if (!owner && req.user.role !== 'admin') throw ApiError.forbidden('Only the submitter can edit this idea');
  if (!['draft', 'needs_revision'].includes(idea.status)) throw ApiError.badRequest(`Ideas in status "${idea.status}" cannot be edited`);
  idea.set(pick(req.body));
  await idea.save();
  await audit(req, 'idea.update', 'Idea', idea._id, { fields: Object.keys(pick(req.body)) });
  if (req.body.submit) {
    if (req.body.responseNote) await Comment.create({ idea: idea._id, author: req.user._id, body: req.body.responseNote, kind: 'revision_response' });
    await ideaService.submitIdea(idea, req.user, { resubmission: idea.status === 'needs_revision', note: req.body.responseNote ? `Resubmitted: ${req.body.responseNote.slice(0, 140)}` : undefined });
  }
  res.json({ success: true, idea });
});

// DELETE /api/ideas/:id — drafts only (history and other children are removed by ON DELETE CASCADE)
exports.remove = asyncHandler(async (req, res) => {
  const idea = await loadIdea(req, []);
  if (String(idea.submittedBy) !== String(req.user._id)) throw ApiError.forbidden();
  if (idea.status !== 'draft') throw ApiError.badRequest('Only drafts can be deleted');
  await idea.destroy();
  res.json({ success: true });
});

// ── AI endpoints for the live assistant (drafts, not yet saved) ──
const draftOf = (b) => ({ title: b.title || '', body: ideaText({ ...b, title: '' }), department: b.department });

exports.aiDuplicates = asyncHandler(async (req, res) => {
  const d = draftOf(req.body);
  if ((d.title + d.body).trim().length < 15) return res.json({ success: true, result: { matches: [], method: null } });
  const result = await ai.duplicates.findSimilar(d, { excludeIdeaId: req.body.excludeIdeaId, limit: 5 });
  res.json({ success: true, result });
});

exports.aiSuggestions = asyncHandler(async (req, res) => {
  const related = Array.isArray(req.body.related) ? req.body.related : [];
  const env = await ai.synthesis.generateSuggestions(req.body, related);
  res.json({ success: true, ...env });
});

exports.aiQuality = asyncHandler(async (req, res) => {
  res.json({ success: true, result: ai.synthesis.qualityCheck(req.body) });
});

exports.aiEvaluateDraft = asyncHandler(async (req, res) => {
  const project = isId(req.body.project) ? await Project.findByPk(String(req.body.project)) : null;
  const env = await ai.evaluation.evaluateIdea(req.body, { projectName: project?.name, strategicGoals: project?.strategicGoals || [] });
  res.json({ success: true, ...env });
});

// POST /api/ideas/:id/evaluate — re-run the full AI analysis
exports.evaluate = asyncHandler(async (req, res) => {
  const idea = await loadIdea(req, []);
  if (idea.status === 'draft') throw ApiError.badRequest('Submit the idea before running a full evaluation');
  const result = await ideaService.runFullAnalysis(idea, { requestedBy: req.user._id });
  await ideaService.recordStatus(idea, idea.status, idea.status, req.user, `AI analysis re-run — advisory score ${result.evaluation.data.weightedScore}/100`);
  await audit(req, 'idea.ai_reevaluate', 'Idea', idea._id);
  res.json({ success: true, evaluation: result.evaluation, duplicates: result.duplicates });
});

// GET /api/ideas/:id/duplicates
exports.duplicates = asyncHandler(async (req, res) => {
  const idea = await loadIdea(req, []);
  const result = await ai.duplicates.findSimilar({ title: idea.title, body: ideaText({ ...idea.toObject(), title: '' }) }, { excludeIdeaId: idea._id });
  res.json({ success: true, result });
});

// POST /api/ideas/:id/review-assist — AI review assistant (reviewer/admin)
exports.reviewAssist = asyncHandler(async (req, res) => {
  const idea = await loadIdea(req, []);
  const evaluation = await ideaService.latestAnalysis(idea._id, 'evaluation');
  const [reviews, comments] = await Promise.all([
    Review.findAll({ where: { ideaId: idea._id }, attributes: Review.fields('comments action reviewerName'), order: [['createdAt', 'ASC']] }),
    Comment.findAll({ where: { ideaId: idea._id }, include: [Comment.inc('author', 'name role')], order: [['createdAt', 'ASC']] }),
  ]);
  const inputs = [
    ...reviews.filter((r) => r.comments).map((r) => ({ by: r.reviewerName, action: r.action, text: r.comments })),
    ...comments.filter((c) => c.author && c.author.role !== 'employee').map((c) => ({ by: c.author.name, text: c.body })),
    ...(req.body.draftComment ? [{ by: req.user.name, text: req.body.draftComment, draft: true }] : []),
  ];
  const env = await ai.reviewAssistant.assistReview(idea, evaluation?.result, inputs);
  const saved = await AIAnalysis.create({ idea: idea._id, type: 'review_assist', provider: env.provider, model: env.model, fallbackReason: env.fallbackReason, result: env.data, requestedBy: req.user._id });
  res.json({ success: true, reviewAssist: saved });
});

async function relatedIdea(idea, relatedId, message) {
  const other = isId(relatedId) ? await Idea.findByPk(String(relatedId)) : null;
  if (!other || String(other._id) === String(idea._id)) throw ApiError.badRequest(message);
  return other;
}

async function ensureLink(idea, other, relation) {
  const existing = await IdeaLink.findOne({ where: { parentId: idea._id, relatedIdeaId: other._id } });
  if (!existing) await IdeaLink.create({ parentId: idea._id, idea: other._id, relation, linkedAt: new Date() });
}

async function linkIdeas(idea, relatedId, user) {
  const other = await relatedIdea(idea, relatedId, 'Invalid related idea');
  await ensureLink(idea, other, 'related');
  await DuplicateRelationship.update({ status: 'linked' }, { where: { ideaId: idea._id, relatedIdeaId: other._id } });
  await ideaService.recordStatus(idea, idea.status, idea.status, user, `Linked to related idea ${other.ideaId}`);
  return other;
}

async function proposeMerge(idea, relatedId, user, note) {
  const other = await relatedIdea(idea, relatedId, 'Invalid idea for merge');
  await MergeProposal.create({ parentId: idea._id, idea: other._id, proposedBy: user._id, note: note || '', at: new Date() });
  await ensureLink(idea, other, 'merge_proposed');
  await DuplicateRelationship.update({ status: 'merge_proposed' }, { where: { ideaId: idea._id, relatedIdeaId: other._id } });
  await ideaService.recordStatus(idea, idea.status, idea.status, user, `Merge proposed with ${other.ideaId} — pending reviewer decision (not merged automatically)`);
  for (const pid of new Set([String(idea.project), String(other.project)])) {
    await notifyProjectReviewers(pid, { type: 'merge_proposed', title: 'Merge proposed', message: `${idea.ideaId} proposes merging with ${other.ideaId}`, link: `/reviewer/ideas/${idea._id}`, idea: idea._id, project: pid });
  }
  return other;
}

exports.link = asyncHandler(async (req, res) => {
  const idea = await loadIdea(req, []);
  const other = await linkIdeas(idea, req.body.relatedIdeaId, req.user);
  res.json({ success: true, message: `Linked to ${other.ideaId}` });
});

exports.proposeMerge = asyncHandler(async (req, res) => {
  const idea = await loadIdea(req, []);
  const other = await proposeMerge(idea, req.body.relatedIdeaId, req.user, req.body.note);
  res.json({ success: true, message: `Merge with ${other.ideaId} proposed to reviewers` });
});

// PATCH /api/ideas/:id/merge-proposals/:pid { status: accepted|declined } — reviewer/admin decision, audited
exports.decideMerge = asyncHandler(async (req, res) => {
  const idea = await loadIdea(req, []);
  const p = isId(req.params.pid) ? await MergeProposal.findOne({ where: { id: req.params.pid, parentId: idea._id } }) : null;
  if (!p) throw ApiError.notFound('Merge proposal not found');
  if (!['accepted', 'declined'].includes(req.body.status)) throw ApiError.badRequest('status must be accepted or declined');
  p.status = req.body.status;
  await p.save();
  const other = await Idea.findByPk(p.idea, { attributes: Idea.fields('ideaId') });
  await ideaService.recordStatus(idea, idea.status, idea.status, req.user, `Merge proposal with ${other?.ideaId} ${req.body.status}`);
  await audit(req, 'idea.merge_decision', 'Idea', idea._id, { proposal: req.params.pid, status: req.body.status });
  res.json({ success: true, idea: await reloadIdea(idea._id) });
});

exports.dismissRelation = asyncHandler(async (req, res) => {
  const idea = await loadIdea(req, []);
  if (req.user.role === 'employee') throw ApiError.forbidden();
  const rid = String(req.params.relatedId);
  await DuplicateRelationship.update(
    { status: 'dismissed' },
    { where: { [Op.or]: [{ ideaId: idea._id, relatedIdeaId: rid }, { ideaId: rid, relatedIdeaId: idea._id }] } }
  );
  await audit(req, 'idea.dismiss_similarity', 'Idea', idea._id, { relatedId: req.params.relatedId });
  res.json({ success: true });
});
