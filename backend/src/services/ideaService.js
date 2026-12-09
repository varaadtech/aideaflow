/**
 * Idea lifecycle orchestration: submission pipeline, AI analysis, status transitions.
 */
const { Idea, Project, AIAnalysis, DuplicateRelationship, StatusHistory, User } = require('../models');
const ai = require('./ai');
const { notify, notifyAdmins, notifyProjectReviewers } = require('./notificationService');
const { ideaText } = require('./ai/embeddingService');

async function nextIdeaId() {
  const last = await Idea.find({ ideaId: /^IDEA-\d+$/ }).select('ideaId').lean();
  const max = last.reduce((m, i) => Math.max(m, Number(i.ideaId.split('-')[1]) || 0), 0);
  return `IDEA-${String(max + 1).padStart(3, '0')}`;
}

async function recordStatus(idea, from, to, actor, note, at) {
  const doc = {
    idea: idea._id,
    from,
    to,
    changedBy: actor?._id,
    changedByName: actor?.name || 'IdeaLoop AI',
    role: actor?.role || 'system',
    note,
  };
  if (at) { doc.createdAt = at; doc.updatedAt = at; }
  return StatusHistory.create([doc], { timestamps: !at }).then((r) => r[0]);
}

/**
 * Runs duplicate detection + evaluation + suggestions and persists them.
 * Returns { evaluation, duplicates, suggestions }.
 */
async function runFullAnalysis(idea, { requestedBy, forceDemo = false } = {}) {
  const project = await Project.findById(idea.project);
  const draft = { title: idea.title, body: ideaText({ ...idea.toObject(), title: '' }), department: idea.department };

  // Service 1: embeddings + duplicates
  await ai.embeddings.ensureIdeaEmbedding(idea).catch((e) => console.warn('[ai] embedding store failed:', e.message));
  const dup = await ai.duplicates.findSimilar(draft, { excludeIdeaId: idea._id, limit: 5 });
  await DuplicateRelationship.deleteMany({ idea: idea._id, status: 'detected' });
  for (const m of dup.matches) {
    await DuplicateRelationship.findOneAndUpdate(
      { idea: idea._id, relatedIdea: m.ideaRef },
      {
        similarity: m.similarity,
        relationship: m.relationship,
        method: dup.method,
        explanation: m.explanation,
        sharedAspects: m.sharedAspects,
        alreadyCovered: m.alreadyCovered,
        additionalValue: m.additionalValue,
        combinationSuggestion: m.combinationSuggestion,
        provider: dup.explanationProvider,
      },
      { upsert: true, setDefaultsOnInsert: true }
    );
  }
  const top = dup.matches[0];

  // Service 3: evaluation
  const evalEnv = await ai.evaluation.evaluateIdea(
    idea,
    {
      projectName: project?.name,
      strategicGoals: project?.strategicGoals || [],
      relatedIdeas: dup.matches.map((m) => ({ ideaId: m.ideaId, title: m.title, similarity: m.similarity, relationship: m.relationship })),
      maxSimilarity: top?.similarity || 0,
      maxRelationship: top?.relationship || 'unique',
      relatedIdeaId: top?.ideaId,
    },
    { forceDemo }
  );
  await AIAnalysis.create({
    idea: idea._id,
    type: 'evaluation',
    provider: evalEnv.provider,
    model: evalEnv.model,
    fallbackReason: evalEnv.fallbackReason,
    weightedScore: evalEnv.data.weightedScore,
    result: evalEnv.data,
    requestedBy,
  });

  // Service 2: improvement suggestions (stored for the details view)
  const sugEnv = await ai.synthesis.generateSuggestions(idea.toObject(), dup.matches);
  await AIAnalysis.create({ idea: idea._id, type: 'suggestions', provider: sugEnv.provider, model: sugEnv.model, fallbackReason: sugEnv.fallbackReason, result: sugEnv.data, requestedBy });

  idea.aiScore = evalEnv.data.weightedScore;
  idea.aiProvider = evalEnv.provider;
  await idea.save();
  return { evaluation: evalEnv, duplicates: dup, suggestions: sugEnv };
}

/** Submit (or resubmit) an idea: status → submitted, AI analysis, notifications. */
async function submitIdea(idea, actor, { resubmission = false, note } = {}) {
  const from = idea.status;
  idea.status = 'submitted';
  idea.submittedAt = idea.submittedAt || new Date();
  if (resubmission) idea.revisionCount += 1;
  await idea.save();
  await recordStatus(idea, from, 'submitted', actor, note || (resubmission ? 'Resubmitted after revision' : 'Idea submitted'));

  let analysis = null;
  try {
    analysis = await runFullAnalysis(idea, { requestedBy: actor._id });
    await recordStatus(idea, 'submitted', 'submitted', null, `AI analysis completed — advisory score ${analysis.evaluation.data.weightedScore}/100 (${analysis.evaluation.provider === 'openai' ? 'live AI' : 'demo AI'})`);
  } catch (err) {
    console.error('[ai] analysis failed:', err);
    await recordStatus(idea, 'submitted', 'submitted', null, 'AI analysis could not be completed; reviewers can re-run it.');
  }

  const link = `/employee/ideas/${idea._id}`;
  await notify(actor._id, {
    type: resubmission ? 'idea_resubmitted' : 'idea_submitted',
    title: resubmission ? 'Revision submitted' : 'Idea submitted successfully',
    message: `${idea.ideaId} “${idea.title}” is now with reviewers.`,
    link,
    idea: idea._id,
    project: idea.project,
  });
  await notifyProjectReviewers(idea.project, {
    type: resubmission ? 'employee_responded' : 'new_idea_for_review',
    title: resubmission ? 'Employee responded to feedback' : 'New idea assigned for review',
    message: `${idea.ideaId} “${idea.title}” from ${actor.name}`,
    link: `/reviewer/ideas/${idea._id}`,
    idea: idea._id,
    project: idea.project,
  });
  if (!resubmission) {
    await notifyAdmins({ type: 'new_idea', title: 'New idea submitted', message: `${idea.ideaId} “${idea.title}” by ${actor.name}`, link: `/admin/ideas/${idea._id}`, idea: idea._id, project: idea.project });
  }
  return analysis;
}

/** Accepts a Mongo id or a human-readable code such as IDEA-001 */
async function findIdea(idOrCode) {
  if (require('mongoose').isValidObjectId(idOrCode)) return Idea.findById(idOrCode);
  return Idea.findOne({ ideaId: String(idOrCode).toUpperCase() });
}

async function latestAnalysis(ideaId, type) {
  return AIAnalysis.findOne({ idea: ideaId, type }).sort({ createdAt: -1 });
}

async function reviewerIdsFor(projectId) {
  const p = await Project.findById(projectId).select('reviewers');
  return p ? p.reviewers : [];
}

module.exports = { findIdea, nextIdeaId, recordStatus, runFullAnalysis, submitIdea, latestAnalysis, reviewerIdsFor, User };
