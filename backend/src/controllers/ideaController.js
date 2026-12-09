const mongoose = require('mongoose');
const { Idea, Project, AIAnalysis, DuplicateRelationship, Review, Comment, StatusHistory, Implementation, Milestone, ImpactMetric } = require('../models');
const { asyncHandler, ApiError, validate, escapeRegex } = require('../utils/errors');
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
  if (o.estimatedCost === '' || o.estimatedCost === null) o.estimatedCost = undefined;
  else if (o.estimatedCost !== undefined) o.estimatedCost = Number(o.estimatedCost);
  return o;
}

async function canView(user, idea) {
  if (user.role === 'admin') return true;
  if (String(idea.submittedBy._id || idea.submittedBy) === String(user._id)) return true;
  const ids = await accessibleProjectIds(user);
  return ids.includes(String(idea.project._id || idea.project));
}

async function loadIdea(req) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    const byCode = await Idea.findOne({ ideaId: req.params.id.toUpperCase() });
    if (!byCode) throw ApiError.notFound('Idea not found');
    req.params.id = byCode._id;
  }
  const idea = await Idea.findById(req.params.id);
  if (!idea) throw ApiError.notFound('Idea not found');
  if (!(await canView(req.user, idea))) throw ApiError.forbidden('You do not have access to this idea');
  return idea;
}

// Builds the role-aware filter for idea lists
async function scopedFilter(user, q) {
  const f = {};
  if (user.role === 'employee') f.submittedBy = user._id;
  else if (user.role === 'reviewer') {
    const ids = await accessibleProjectIds(user);
    f.project = { $in: ids };
    f.status = { $ne: 'draft' };
  }
  if (q.project) {
    if (f.project && !f.project.$in.map(String).includes(String(q.project))) throw ApiError.forbidden('You are not assigned to this project');
    f.project = q.project;
  }
  if (q.status === 'pending') f.status = { $in: PENDING_STATUSES };
  else if (q.status && q.status !== 'all') f.status = q.status;
  if (q.department) f.department = q.department;
  if (q.employee && user.role !== 'employee') f.submittedBy = q.employee;
  if (q.from || q.to) {
    f.submittedAt = {};
    if (q.from) f.submittedAt.$gte = new Date(q.from);
    if (q.to) f.submittedAt.$lte = new Date(`${q.to}T23:59:59`);
  }
  if (q.minScore || q.maxScore) {
    f.aiScore = {};
    if (q.minScore) f.aiScore.$gte = Number(q.minScore);
    if (q.maxScore) f.aiScore.$lte = Number(q.maxScore);
  }
  if (q.reviewer) {
    const allowed = (await Project.find({ reviewers: q.reviewer }).select("_id")).map((p) => String(p._id));
    if (f.project && f.project.$in) f.project = { $in: f.project.$in.map(String).filter((x) => allowed.includes(x)) };
    else if (f.project) f.project = allowed.includes(String(f.project)) ? f.project : { $in: [] };
    else f.project = { $in: allowed };
  }
  if (q.implStatus) {
    const impls = await Implementation.find({ status: q.implStatus }).select('idea');
    f._id = { $in: impls.map((i) => i.idea) };
  }
  if (q.q) {
    const rx = new RegExp(escapeRegex(q.q), 'i');
    f.$or = [{ title: rx }, { ideaId: rx }, { problemStatement: rx }, { proposedSolution: rx }];
  }
  return f;
}

async function decorate(ideas) {
  const ids = ideas.map((i) => i._id);
  const [comments, impls, reviews] = await Promise.all([
    Comment.aggregate([{ $match: { idea: { $in: ids } } }, { $group: { _id: '$idea', n: { $sum: 1 } } }]),
    Implementation.find({ idea: { $in: ids } }).select('idea status progress owner').populate('owner', 'name'),
    Review.aggregate([{ $match: { idea: { $in: ids } } }, { $group: { _id: '$idea', n: { $sum: 1 } } }]),
  ]);
  const cm = Object.fromEntries(comments.map((c) => [String(c._id), c.n]));
  const rv = Object.fromEntries(reviews.map((c) => [String(c._id), c.n]));
  const im = Object.fromEntries(impls.map((i) => [String(i.idea), i]));
  return ideas.map((i) => {
    const o = i.toObject ? i.toObject() : i;
    return { ...o, commentsCount: (cm[String(o._id)] || 0) + (rv[String(o._id)] || 0), reviewCount: rv[String(o._id)] || 0, implementation: im[String(o._id)] || null };
  });
}

// GET /api/ideas
exports.list = asyncHandler(async (req, res) => {
  const filter = await scopedFilter(req.user, req.query);
  const sortMap = { newest: { submittedAt: -1, createdAt: -1 }, oldest: { submittedAt: 1 }, score: { aiScore: -1 }, updated: { updatedAt: -1 } };
  const ideas = await Idea.find(filter)
    .populate('project', 'name code')
    .populate('submittedBy', 'name department')
    .populate('lastReviewedBy', 'name')
    .sort(sortMap[req.query.sort] || sortMap.newest)
    .limit(Math.min(Number(req.query.limit) || 500, 1000));
  res.json({ success: true, ideas: await decorate(ideas) });
});

// GET /api/ideas/search?q=
exports.search = asyncHandler(async (req, res) => {
  if (!req.query.q || req.query.q.trim().length < 2) return res.json({ success: true, ideas: [] });
  const filter = await scopedFilter(req.user, { q: req.query.q.trim() });
  const ideas = await Idea.find(filter).select('ideaId title status project aiScore').populate('project', 'name').limit(10);
  res.json({ success: true, ideas });
});

// GET /api/ideas/:id — full bundle for the details / review workspace
exports.get = asyncHandler(async (req, res) => {
  const idea = await loadIdea(req);
  await idea.populate([
    { path: 'project', select: 'name code department strategicGoals' },
    { path: 'submittedBy', select: 'name email department title' },
    { path: 'linkedIdeas.idea', select: 'ideaId title status' },
    { path: 'mergeProposals.idea', select: 'ideaId title status' },
    { path: 'mergeProposals.proposedBy', select: 'name' },
  ]);
  const [evaluation, suggestions, reviewAssist, outgoing, incoming, reviews, comments, history, implementation] = await Promise.all([
    ideaService.latestAnalysis(idea._id, 'evaluation'),
    ideaService.latestAnalysis(idea._id, 'suggestions'),
    req.user.role === 'employee' ? null : ideaService.latestAnalysis(idea._id, 'review_assist'),
    DuplicateRelationship.find({ idea: idea._id, status: { $ne: 'dismissed' } }).populate({ path: 'relatedIdea', select: 'ideaId title status department project submittedBy', populate: [{ path: 'project', select: 'name' }, { path: 'submittedBy', select: 'name' }] }).sort({ similarity: -1 }),
    DuplicateRelationship.find({ relatedIdea: idea._id, status: { $ne: 'dismissed' } }).populate({ path: 'idea', select: 'ideaId title status department project submittedBy', populate: [{ path: 'project', select: 'name' }, { path: 'submittedBy', select: 'name' }] }).sort({ similarity: -1 }),
    Review.find({ idea: idea._id }).populate('reviewer', 'name role').sort({ createdAt: 1 }),
    Comment.find({ idea: idea._id }).populate('author', 'name role department').sort({ createdAt: 1 }),
    StatusHistory.find({ idea: idea._id }).sort({ createdAt: 1 }),
    Implementation.findOne({ idea: idea._id }).populate('owner', 'name email department'),
  ]);
  let impl = null;
  if (implementation) {
    const [milestones, metrics] = await Promise.all([Milestone.find({ implementation: implementation._id }).sort({ order: 1, dueDate: 1 }), ImpactMetric.find({ implementation: implementation._id })]);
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
  res.status(201).json({ success: true, idea, aiScore: analysis?.evaluation?.data?.weightedScore ?? null });
});

// PUT /api/ideas/:id — edit draft / revise; { submit: true } submits or resubmits
exports.update = asyncHandler(async (req, res) => {
  const idea = await loadIdea(req);
  const owner = String(idea.submittedBy) === String(req.user._id);
  if (!owner && req.user.role !== 'admin') throw ApiError.forbidden('Only the submitter can edit this idea');
  if (!['draft', 'needs_revision'].includes(idea.status)) throw ApiError.badRequest(`Ideas in status "${idea.status}" cannot be edited`);
  Object.assign(idea, pick(req.body));
  await idea.save();
  await audit(req, 'idea.update', 'Idea', idea._id, { fields: Object.keys(pick(req.body)) });
  if (req.body.submit) {
    if (req.body.responseNote) await Comment.create({ idea: idea._id, author: req.user._id, body: req.body.responseNote, kind: 'revision_response' });
    await ideaService.submitIdea(idea, req.user, { resubmission: idea.status === 'needs_revision', note: req.body.responseNote ? `Resubmitted: ${req.body.responseNote.slice(0, 140)}` : undefined });
  }
  res.json({ success: true, idea });
});

// DELETE /api/ideas/:id — drafts only
exports.remove = asyncHandler(async (req, res) => {
  const idea = await loadIdea(req);
  if (String(idea.submittedBy) !== String(req.user._id)) throw ApiError.forbidden();
  if (idea.status !== 'draft') throw ApiError.badRequest('Only drafts can be deleted');
  await StatusHistory.deleteMany({ idea: idea._id });
  await idea.deleteOne();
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
  const project = req.body.project ? await Project.findById(req.body.project) : null;
  const env = await ai.evaluation.evaluateIdea(req.body, { projectName: project?.name, strategicGoals: project?.strategicGoals || [] });
  res.json({ success: true, ...env });
});

// POST /api/ideas/:id/evaluate — re-run the full AI analysis
exports.evaluate = asyncHandler(async (req, res) => {
  const idea = await loadIdea(req);
  if (idea.status === 'draft') throw ApiError.badRequest('Submit the idea before running a full evaluation');
  const result = await ideaService.runFullAnalysis(idea, { requestedBy: req.user._id });
  await ideaService.recordStatus(idea, idea.status, idea.status, req.user, `AI analysis re-run — advisory score ${result.evaluation.data.weightedScore}/100`);
  await audit(req, 'idea.ai_reevaluate', 'Idea', idea._id);
  res.json({ success: true, evaluation: result.evaluation, duplicates: result.duplicates });
});

// GET /api/ideas/:id/duplicates
exports.duplicates = asyncHandler(async (req, res) => {
  const idea = await loadIdea(req);
  const result = await ai.duplicates.findSimilar({ title: idea.title, body: ideaText({ ...idea.toObject(), title: '' }) }, { excludeIdeaId: idea._id });
  res.json({ success: true, result });
});

// POST /api/ideas/:id/review-assist — AI review assistant (reviewer/admin)
exports.reviewAssist = asyncHandler(async (req, res) => {
  const idea = await loadIdea(req);
  const evaluation = await ideaService.latestAnalysis(idea._id, 'evaluation');
  const [reviews, comments] = await Promise.all([
    Review.find({ idea: idea._id }).select('comments action reviewerName'),
    Comment.find({ idea: idea._id }).populate('author', 'name role'),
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

async function linkIdeas(idea, relatedId, user) {
  const other = await Idea.findById(relatedId);
  if (!other || String(other._id) === String(idea._id)) throw ApiError.badRequest('Invalid related idea');
  if (!idea.linkedIdeas.some((l) => String(l.idea) === String(other._id))) {
    idea.linkedIdeas.push({ idea: other._id, relation: 'related', linkedAt: new Date() });
    await idea.save();
  }
  await DuplicateRelationship.updateMany({ idea: idea._id, relatedIdea: other._id }, { status: 'linked' });
  await ideaService.recordStatus(idea, idea.status, idea.status, user, `Linked to related idea ${other.ideaId}`);
  return other;
}

async function proposeMerge(idea, relatedId, user, note) {
  const other = await Idea.findById(relatedId);
  if (!other || String(other._id) === String(idea._id)) throw ApiError.badRequest('Invalid idea for merge');
  idea.mergeProposals.push({ idea: other._id, proposedBy: user._id, note: note || '', at: new Date() });
  if (!idea.linkedIdeas.some((l) => String(l.idea) === String(other._id))) idea.linkedIdeas.push({ idea: other._id, relation: 'merge_proposed', linkedAt: new Date() });
  await idea.save();
  await DuplicateRelationship.updateMany({ idea: idea._id, relatedIdea: other._id }, { status: 'merge_proposed' });
  await ideaService.recordStatus(idea, idea.status, idea.status, user, `Merge proposed with ${other.ideaId} — pending reviewer decision (not merged automatically)`);
  for (const pid of new Set([String(idea.project), String(other.project)])) {
    await notifyProjectReviewers(pid, { type: 'merge_proposed', title: 'Merge proposed', message: `${idea.ideaId} proposes merging with ${other.ideaId}`, link: `/reviewer/ideas/${idea._id}`, idea: idea._id, project: pid });
  }
  return other;
}

exports.link = asyncHandler(async (req, res) => {
  const idea = await loadIdea(req);
  const other = await linkIdeas(idea, req.body.relatedIdeaId, req.user);
  res.json({ success: true, message: `Linked to ${other.ideaId}` });
});

exports.proposeMerge = asyncHandler(async (req, res) => {
  const idea = await loadIdea(req);
  const other = await proposeMerge(idea, req.body.relatedIdeaId, req.user, req.body.note);
  res.json({ success: true, message: `Merge with ${other.ideaId} proposed to reviewers` });
});

// PATCH /api/ideas/:id/merge-proposals/:pid { status: accepted|declined } — reviewer/admin decision, audited
exports.decideMerge = asyncHandler(async (req, res) => {
  const idea = await loadIdea(req);
  const p = idea.mergeProposals.id(req.params.pid);
  if (!p) throw ApiError.notFound('Merge proposal not found');
  if (!['accepted', 'declined'].includes(req.body.status)) throw ApiError.badRequest('status must be accepted or declined');
  p.status = req.body.status;
  await idea.save();
  const other = await Idea.findById(p.idea).select('ideaId');
  await ideaService.recordStatus(idea, idea.status, idea.status, req.user, `Merge proposal with ${other?.ideaId} ${req.body.status}`);
  await audit(req, 'idea.merge_decision', 'Idea', idea._id, { proposal: req.params.pid, status: req.body.status });
  res.json({ success: true, idea });
});

exports.dismissRelation = asyncHandler(async (req, res) => {
  const idea = await loadIdea(req);
  if (req.user.role === 'employee') throw ApiError.forbidden();
  await DuplicateRelationship.updateMany({ $or: [{ idea: idea._id, relatedIdea: req.params.relatedId }, { idea: req.params.relatedId, relatedIdea: idea._id }] }, { status: 'dismissed' });
  await audit(req, 'idea.dismiss_similarity', 'Idea', idea._id, { relatedId: req.params.relatedId });
  res.json({ success: true });
});
