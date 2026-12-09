const { Op } = require('sequelize');
const { Idea, Project, ProjectMember, User, Review, Comment, StatusHistory, Implementation, ImpactMetric, Milestone } = require('../models');
const { order } = require('../models/base');
const { asyncHandler } = require('../utils/errors');
const { accessibleProjectIds, assertProjectAccess } = require('../middleware/auth');
const { PENDING_STATUSES, APPROVED_FAMILY, STATUS_LABELS } = require('../utils/constants');

function monthBuckets(n = 8) {
  const out = [];
  const d = new Date();
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  for (let i = n - 1; i >= 0; i--) {
    const m = new Date(d.getFullYear(), d.getMonth() - i, 1);
    out.push({ key: `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`, label: m.toLocaleString('en-US', { month: 'short' }), start: m });
  }
  return out;
}
const monthKey = (date) => (date ? `${new Date(date).getFullYear()}-${String(new Date(date).getMonth() + 1).padStart(2, '0')}` : null);

function statusCounts(ideas) {
  const c = {};
  ideas.forEach((i) => (c[i.status] = (c[i.status] || 0) + 1));
  const sum = (arr) => arr.reduce((s, k) => s + (c[k] || 0), 0);
  return {
    total: ideas.filter((i) => i.status !== 'draft').length,
    drafts: c.draft || 0,
    submitted: c.submitted || 0,
    underReview: c.under_review || 0,
    pending: sum(PENDING_STATUSES),
    approved: sum(APPROVED_FAMILY),
    approvedOnly: c.approved || 0,
    rejected: c.rejected || 0,
    needsRevision: c.needs_revision || 0,
    parked: c.parked || 0,
    inImplementation: c.in_implementation || 0,
    implemented: c.implemented || 0,
    byStatus: c,
  };
}
const distribution = (c) => Object.entries(c.byStatus).filter(([k]) => k !== 'draft').map(([k, v]) => ({ status: k, name: STATUS_LABELS[k] || k, value: v }));
const avg = (arr) => (arr.length ? Math.round(arr.reduce((s, x) => s + x, 0) / arr.length) : null);

// GET /api/analytics/employee?projectId=
exports.employee = asyncHandler(async (req, res) => {
  const where = { submittedById: req.user._id };
  if (req.query.projectId) {
    await assertProjectAccess(req.user, req.query.projectId);
    where.projectId = String(req.query.projectId);
  }
  const ideas = await Idea.findAll({ where, include: [Idea.inc('project', 'name')], order: order({ updatedAt: -1 }) });
  const ids = ideas.map((i) => i._id);
  const [reviews, comments, impls, history] = await Promise.all([
    Review.findAll({ where: { ideaId: ids }, order: order({ createdAt: 1 }) }),
    Comment.findAll({ where: { ideaId: ids, authorId: { [Op.ne]: req.user._id } }, order: order({ createdAt: 1 }) }),
    Implementation.findAll({ where: { ideaId: ids }, include: [Implementation.inc('idea', 'ideaId title')], order: order({ createdAt: 1 }) }),
    StatusHistory.findAll({ where: { ideaId: ids }, include: [StatusHistory.inc('idea', 'ideaId title')], order: order({ createdAt: -1 }), limit: 15 }),
  ]);
  const c = statusCounts(ideas);
  const months = monthBuckets(8);
  const monthly = months.map((m) => ({
    month: m.label,
    submitted: ideas.filter((i) => monthKey(i.submittedAt) === m.key).length,
    approved: reviews.filter((r) => r.action === 'approve' && monthKey(r.createdAt) === m.key).length,
    rejected: reviews.filter((r) => r.action === 'reject' && monthKey(r.createdAt) === m.key).length,
    revisions: reviews.filter((r) => r.action === 'request_revision' && monthKey(r.createdAt) === m.key).length,
  }));
  let cumA = 0;
  let cumD = 0;
  const approvalTrend = monthly.map((m) => {
    cumA += m.approved;
    cumD += m.approved + m.rejected;
    return { month: m.month, approved: m.approved, rejected: m.rejected, approvalRate: cumD ? Math.round((cumA / cumD) * 100) : null };
  });
  const commentCount = (id) => comments.filter((x) => String(x.idea) === String(id)).length + reviews.filter((r) => String(r.idea) === String(id) && r.comments).length;
  let projects = [];
  if (req.user.role === 'employee') {
    const mine = await ProjectMember.findAll({ where: { userId: req.user._id, role: 'employee' }, attributes: ['projectId'] });
    projects = await Project.findAll({ where: { id: mine.map((m) => String(m.projectId)), status: { [Op.ne]: 'archived' } }, attributes: Project.fields('name code'), order: order({ createdAt: 1 }) });
  }
  res.json({
    success: true,
    user: { name: req.user.name, department: req.user.department, title: req.user.title },
    counts: { ...c, totalReviews: reviews.length, totalComments: comments.length + reviews.filter((r) => r.comments).length, avgAiScore: avg(ideas.filter((i) => typeof i.aiScore === 'number').map((i) => i.aiScore)) },
    distribution: distribution(c),
    monthly,
    approvalTrend,
    implementationProgress: impls.map((i) => ({ ideaId: i.idea?.ideaId, title: i.idea?.title, ideaRef: i.idea?._id, status: i.status, progress: i.progress })),
    recentIdeas: ideas.slice(0, 8).map((i) => ({ _id: i._id, ideaId: i.ideaId, title: i.title, status: i.status, aiScore: i.aiScore, submittedAt: i.submittedAt, updatedAt: i.updatedAt, project: i.project, commentsCount: commentCount(i._id) })),
    recentActivity: history.filter((h) => h.idea).map((h) => ({ _id: h._id, ideaRef: h.idea._id, ideaId: h.idea.ideaId, title: h.idea.title, from: h.from, to: h.to, note: h.note, by: h.changedByName, role: h.role, at: h.createdAt })),
    projects,
  });
});

// GET /api/analytics/reviewer
exports.reviewer = asyncHandler(async (req, res) => {
  const pids = (await accessibleProjectIds(req.user)) || (await Project.findAll({ attributes: ['id'] })).map((p) => String(p._id));
  const projects = await Project.findAll({ where: { id: pids }, attributes: Project.fields('name code'), order: order({ createdAt: 1 }) });
  const ideas = await Idea.findAll({ where: { projectId: pids, status: { [Op.ne]: 'draft' } }, attributes: Idea.fields('status project submittedAt ideaId title') });
  const mine = await Review.findAll({ where: { reviewerId: req.user._id }, include: [Review.inc('idea', 'ideaId title submittedAt status')], order: order({ createdAt: -1 }) });
  const decisions = mine.filter((r) => ['approve', 'reject', 'request_revision', 'park'].includes(r.action));
  const c = statusCounts(ideas);
  const turnaround = decisions.filter((r) => r.idea?.submittedAt).map((r) => (new Date(r.createdAt) - new Date(r.idea.submittedAt)) / 36e5);
  const months = monthBuckets(8);
  const count = (a) => decisions.filter((r) => r.action === a).length;
  res.json({
    success: true,
    counts: {
      totalAssigned: c.total,
      pending: c.pending,
      awaitingAction: c.submitted,
      completedReviews: decisions.length,
      approved: count('approve'),
      rejected: count('reject'),
      revisions: count('request_revision'),
      parked: count('park'),
      avgTurnaroundHours: turnaround.length ? Math.round(turnaround.reduce((s, x) => s + x, 0) / turnaround.length) : null,
    },
    projectDistribution: projects.map((p) => {
      const pi = ideas.filter((i) => String(i.project) === String(p._id));
      const pc = statusCounts(pi);
      return { project: p.name, pending: pc.pending, approved: pc.approved, rejected: pc.rejected, needsRevision: pc.needsRevision, parked: pc.parked, total: pc.total };
    }),
    monthly: months.map((m) => ({
      month: m.label,
      approved: decisions.filter((r) => r.action === 'approve' && monthKey(r.createdAt) === m.key).length,
      rejected: decisions.filter((r) => r.action === 'reject' && monthKey(r.createdAt) === m.key).length,
      revisions: decisions.filter((r) => r.action === 'request_revision' && monthKey(r.createdAt) === m.key).length,
      parked: decisions.filter((r) => r.action === 'park' && monthKey(r.createdAt) === m.key).length,
    })),
    ratio: [
      { name: 'Approved', value: count('approve') },
      { name: 'Rejected', value: count('reject') },
      { name: 'Revision', value: count('request_revision') },
      { name: 'Parked', value: count('park') },
    ],
    recentActivity: mine.slice(0, 10).map((r) => ({ _id: r._id, action: r.action, comments: r.comments, at: r.createdAt, ideaRef: r.idea?._id, ideaId: r.idea?.ideaId, title: r.idea?.title, newStatus: r.newStatus })),
    distribution: distribution(c),
  });
});

async function impactTotals() {
  const metrics = await ImpactMetric.findAll({ include: [ImpactMetric.inc('idea', 'department project ideaId title', [Idea.inc('project', 'name')])], order: order({ createdAt: 1 }) });
  const t = { plannedSavings: 0, realizedSavings: 0, unverifiedSavings: 0, plannedHours: 0, realizedHours: 0 };
  metrics.forEach((m) => {
    if (m.key === 'cost_savings') {
      t.plannedSavings += m.planned || 0;
      if (m.verified) t.realizedSavings += m.actual || 0;
      else t.unverifiedSavings += m.actual || 0;
    }
    if (m.key === 'hours_saved') {
      t.plannedHours += m.planned || 0;
      if (m.verified) t.realizedHours += m.actual || 0;
    }
  });
  return { metrics, totals: t };
}

function groupImpact(metrics, keyFn) {
  const g = {};
  metrics.forEach((m) => {
    const k = keyFn(m);
    if (!k) return;
    g[k] = g[k] || { name: k, plannedSavings: 0, realizedSavings: 0, plannedHours: 0, realizedHours: 0 };
    if (m.key === 'cost_savings') {
      g[k].plannedSavings += m.planned || 0;
      if (m.verified) g[k].realizedSavings += m.actual || 0;
    }
    if (m.key === 'hours_saved') {
      g[k].plannedHours += m.planned || 0;
      if (m.verified) g[k].realizedHours += m.actual || 0;
    }
  });
  return Object.values(g);
}

// GET /api/analytics/organization (admin)
exports.organization = asyncHandler(async (req, res) => {
  const [ideas, users, projects, impls, { metrics, totals }] = await Promise.all([
    Idea.findAll({ where: { status: { [Op.ne]: 'draft' } }, attributes: Idea.fields('status department project submittedAt aiScore decidedAt'), include: [Idea.inc('project', 'name')] }),
    User.findAll({ attributes: User.fields('role isActive') }),
    Project.findAll({ attributes: Project.fields('name status'), order: order({ createdAt: 1 }) }),
    Implementation.findAll({ attributes: Implementation.fields('status completedDate idea createdAt') }),
    impactTotals(),
  ]);
  const c = statusCounts(ideas);
  const months = monthBuckets(8);
  const depts = {};
  ideas.forEach((i) => (depts[i.department] = (depts[i.department] || 0) + 1));
  const plannedByMonth = {};
  const realizedByMonth = {};
  metrics.filter((m) => m.key === 'cost_savings').forEach((m) => {
    const k = monthKey(m.createdAt);
    plannedByMonth[k] = (plannedByMonth[k] || 0) + (m.planned || 0);
    if (m.verified) realizedByMonth[monthKey(m.measuredAt || m.updatedAt)] = (realizedByMonth[monthKey(m.measuredAt || m.updatedAt)] || 0) + (m.actual || 0);
  });
  let cp = 0;
  let cr = 0;
  res.json({
    success: true,
    kpis: {
      employees: users.filter((u) => u.role === 'employee').length,
      reviewers: users.filter((u) => u.role === 'reviewer').length,
      admins: users.filter((u) => u.role === 'admin').length,
      activeUsers: users.filter((u) => u.isActive).length,
      projects: projects.filter((p) => p.status !== 'archived').length,
      ...c,
      estimatedSavings: totals.plannedSavings,
      realizedSavings: totals.realizedSavings,
      unverifiedSavings: totals.unverifiedSavings,
      plannedHours: totals.plannedHours,
      realizedHours: totals.realizedHours,
      avgAiScore: avg(ideas.filter((i) => typeof i.aiScore === 'number').map((i) => i.aiScore)),
    },
    distribution: distribution(c),
    departments: Object.entries(depts).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value),
    projectPerformance: projects.map((p) => {
      const pi = ideas.filter((i) => String(i.project?._id) === String(p._id));
      const pc = statusCounts(pi);
      return { project: p.name, submitted: pc.total, approved: pc.approved, implemented: pc.implemented, rejected: pc.rejected, avgScore: avg(pi.filter((i) => i.aiScore != null).map((i) => i.aiScore)) || 0 };
    }),
    monthly: months.map((m) => ({
      month: m.label,
      submitted: ideas.filter((i) => monthKey(i.submittedAt) === m.key).length,
      decided: ideas.filter((i) => monthKey(i.decidedAt) === m.key).length,
    })),
    implementationTrend: months.map((m) => ({
      month: m.label,
      completed: impls.filter((i) => i.status === 'completed' && monthKey(i.completedDate) === m.key).length,
      started: impls.filter((i) => monthKey(i.createdAt) === m.key).length,
    })),
    plannedVsRealized: months.map((m) => {
      cp += plannedByMonth[m.key] || 0;
      cr += realizedByMonth[m.key] || 0;
      return { month: m.label, planned: cp, realized: cr };
    }),
  });
});

// GET /api/analytics/impact (admin)
exports.impact = asyncHandler(async (req, res) => {
  const [impls, { metrics, totals }] = await Promise.all([
    Implementation.findAll({ include: [Implementation.inc('idea', 'ideaId title department project status', [Idea.inc('project', 'name')]), Implementation.inc('owner', 'name')], order: order({ createdAt: 1 }) }),
    impactTotals(),
  ]);
  const completed = impls.filter((i) => i.status === 'completed').length;
  const cancelled = impls.filter((i) => i.status === 'cancelled').length;
  const ideaRows = impls.filter((i) => i.idea).map((i) => {
    const ms = metrics.filter((m) => String(m.implementation) === String(i._id));
    const cost = ms.filter((m) => m.key === 'cost_savings');
    const hours = ms.filter((m) => m.key === 'hours_saved');
    return {
      ideaRef: i.idea._id,
      ideaId: i.idea.ideaId,
      title: i.idea.title,
      project: i.idea.project?.name,
      department: i.idea.department,
      status: i.status,
      progress: i.progress,
      owner: i.owner?.name,
      plannedSavings: cost.reduce((s, m) => s + (m.planned || 0), 0),
      realizedSavings: cost.filter((m) => m.verified).reduce((s, m) => s + (m.actual || 0), 0),
      unverified: cost.filter((m) => !m.verified && m.actual != null).reduce((s, m) => s + (m.actual || 0), 0),
      plannedHours: hours.reduce((s, m) => s + (m.planned || 0), 0),
      realizedHours: hours.filter((m) => m.verified).reduce((s, m) => s + (m.actual || 0), 0),
    };
  });
  res.json({
    success: true,
    totals: {
      ...totals,
      implemented: completed,
      inFlight: impls.filter((i) => ['planning', 'in_progress', 'on_hold'].includes(i.status)).length,
      notStarted: impls.filter((i) => i.status === 'not_started').length,
      cancelled,
      successRate: completed + cancelled ? Math.round((completed / (completed + cancelled)) * 100) : null,
      realizationRate: totals.plannedSavings ? Math.round((totals.realizedSavings / totals.plannedSavings) * 100) : null,
    },
    byProject: groupImpact(metrics, (m) => m.idea?.project?.name),
    byDepartment: groupImpact(metrics, (m) => m.idea?.department),
    ideas: ideaRows,
    statusBreakdown: ['not_started', 'planning', 'in_progress', 'on_hold', 'completed', 'cancelled'].map((s) => ({ status: s, value: impls.filter((i) => i.status === s).length })),
  });
});

// GET /api/analytics/reports (admin) — funnel, leaderboards, reviewer performance, top ideas
exports.reports = asyncHandler(async (req, res) => {
  const [ideas, reviews, reviewers, milestones] = await Promise.all([
    Idea.findAll({ where: { status: { [Op.ne]: 'draft' } }, include: [Idea.inc('submittedBy', 'name department'), Idea.inc('project', 'name')], order: order({ createdAt: 1 }) }),
    Review.findAll({ include: [Review.inc('idea', 'submittedAt')] }),
    User.findAll({ where: { role: ['reviewer', 'admin'] }, attributes: User.fields('name role'), order: order({ createdAt: 1 }) }),
    Milestone.findAll(),
  ]);
  const reviewedIds = new Set(reviews.map((r) => String(r.idea?._id)));
  const funnel = [
    { stage: 'Submitted', value: ideas.length },
    { stage: 'Reviewed', value: ideas.filter((i) => reviewedIds.has(String(i._id))).length },
    { stage: 'Approved', value: ideas.filter((i) => APPROVED_FAMILY.includes(i.status)).length },
    { stage: 'In implementation', value: ideas.filter((i) => ['in_implementation', 'implemented'].includes(i.status)).length },
    { stage: 'Implemented', value: ideas.filter((i) => i.status === 'implemented').length },
  ];
  const contributors = {};
  ideas.forEach((i) => {
    const k = i.submittedBy?.name || 'Unknown';
    contributors[k] = contributors[k] || { name: k, department: i.submittedBy?.department, submitted: 0, approved: 0, implemented: 0, scores: [] };
    contributors[k].submitted += 1;
    if (APPROVED_FAMILY.includes(i.status)) contributors[k].approved += 1;
    if (i.status === 'implemented') contributors[k].implemented += 1;
    if (i.aiScore != null) contributors[k].scores.push(i.aiScore);
  });
  res.json({
    success: true,
    funnel,
    topIdeas: [...ideas].filter((i) => i.aiScore != null).sort((a, b) => b.aiScore - a.aiScore).slice(0, 8).map((i) => ({ _id: i._id, ideaId: i.ideaId, title: i.title, aiScore: i.aiScore, status: i.status, project: i.project?.name, submittedBy: i.submittedBy?.name })),
    contributors: Object.values(contributors).map(({ scores, ...c }) => ({ ...c, avgScore: avg(scores) })).sort((a, b) => b.submitted - a.submitted),
    reviewerPerformance: reviewers.map((r) => {
      const rs = reviews.filter((x) => String(x.reviewer) === String(r._id) && x.action !== 'move_to_under_review');
      const t = rs.filter((x) => x.idea?.submittedAt).map((x) => (new Date(x.createdAt) - new Date(x.idea.submittedAt)) / 36e5);
      return { name: r.name, role: r.role, decisions: rs.length, approved: rs.filter((x) => x.action === 'approve').length, rejected: rs.filter((x) => x.action === 'reject').length, revisions: rs.filter((x) => x.action === 'request_revision').length, avgTurnaroundHours: t.length ? Math.round(t.reduce((s, x) => s + x, 0) / t.length) : null };
    }).filter((r) => r.decisions > 0),
    aiVsHuman: ideas.filter((i) => i.aiScore != null && ['approved', 'in_implementation', 'implemented', 'rejected'].includes(i.status)).map((i) => ({ ideaId: i.ideaId, aiScore: i.aiScore, decision: i.status === 'rejected' ? 'Rejected' : 'Approved' })),
    milestoneStats: { total: milestones.length, completed: milestones.filter((m) => m.status === 'completed').length, delayed: milestones.filter((m) => m.status === 'delayed').length },
  });
});
