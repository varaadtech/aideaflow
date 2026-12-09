/**
 * AI SERVICE 1 (part B): duplicate / overlap detection.
 * 1) embed the idea  2) cosine similarity vs. stored idea embeddings (in-app or Atlas $vectorSearch)
 * 3) classify relationship by configurable thresholds (signals only, never a verdict)
 * 4) ask the reasoning model (or the deterministic demo explainer) to explain the overlap.
 */
const config = require('../../config/env');
const provider = require('./provider');
const { embedDraft, ensureIdeaEmbedding, ideaText, LOCAL_MODEL } = require('./embeddingService');
const { cosine, detectConcepts, firstSentence } = require('./text');
const { CONCEPTS } = require('./knowledge');
const { Idea, IdeaEmbedding } = require('../../models');

const GENERIC = new Set(['time', 'test']);
const label = (k) => CONCEPTS[k]?.label || k;
const list = (keys) => keys.map(label).join(', ');

function thresholdsFor(model) {
  return model === LOCAL_MODEL ? config.ai.thresholds.demo : config.ai.thresholds.embedding;
}

function classify(sim, t, newC, oldC) {
  if (sim >= t.exact) return 'exact_duplicate';
  if (sim >= t.strong) return 'strong_overlap';
  const uniqNew = [...newC.keys()].filter((k) => !oldC.has(k) && !GENERIC.has(k));
  const uniqOld = [...oldC.keys()].filter((k) => !newC.has(k) && !GENERIC.has(k));
  if (sim >= t.partial) return uniqNew.length && uniqOld.length ? 'complementary' : 'partial_overlap';
  if (sim >= t.complementary) return 'complementary';
  return 'unique';
}

function demoExplain(draft, existing) {
  const newC = detectConcepts(`${draft.title}\n${draft.body}`);
  const oldC = detectConcepts(`${existing.title}\n${ideaText(existing)}`);
  const shared = [...newC.keys()].filter((k) => oldC.has(k) && !GENERIC.has(k));
  const onlyOld = [...oldC.keys()].filter((k) => !newC.has(k) && !GENERIC.has(k));
  const onlyNew = [...newC.keys()].filter((k) => !oldC.has(k) && !GENERIC.has(k));
  const sharedText = shared.length ? list(shared) : 'a similar problem space';
  const explanation =
    `Both ideas address ${sharedText}. ${existing.ideaId} ("${existing.title}") ` +
    (onlyOld.length ? `focuses on ${list(onlyOld)}` : 'covers essentially the same scope') +
    (onlyNew.length ? `, while this idea adds ${list(onlyNew)}.` : ', and this idea does not yet add a clearly distinct capability.');
  const alreadyCovered = [
    ...shared.map((k) => `${label(k)} — already proposed in ${existing.ideaId}`),
    existing.proposedSolution ? `Existing approach: ${firstSentence(existing.proposedSolution, 140)}` : null,
  ].filter(Boolean);
  const additionalValue = onlyNew.length
    ? onlyNew.map((k) => `Contributes ${label(k).toLowerCase()} not present in ${existing.ideaId}`)
    : [
        `Add measurable targets (baseline and expected improvement) that ${existing.ideaId} lacks`,
        `Offer to extend ${existing.ideaId} with your team's requirements instead of a parallel build`,
      ];
  const combinationSuggestion = onlyOld.length || onlyNew.length
    ? `Consider a combined solution: ${onlyOld.length ? `${existing.ideaId}'s ${list(onlyOld).toLowerCase()}` : `${existing.ideaId}'s core capability`}` +
      `${onlyNew.length ? ` together with this idea's ${list(onlyNew).toLowerCase()}` : ''}, delivered as one ${shared.length ? label(shared[0]).toLowerCase() : 'shared'} capability. ` +
      'Keep both proposals on record so reviewers can credit each contributor.'
    : `This looks very close to ${existing.ideaId}. Linking to it or proposing a merge may be more effective than a separate idea.`;
  return { explanation, sharedAspects: shared.map(label), alreadyCovered, additionalValue, combinationSuggestion };
}

async function liveExplain(draft, matches) {
  const system =
    'You are an innovation analyst. Compare a NEW idea with EXISTING ideas found by embedding similarity. ' +
    'Similarity scores are signals, not verdicts: never recommend automatic rejection. ' +
    'Return strict JSON: {"items":[{"ideaId":string,"explanation":string,"sharedAspects":string[],' +
    '"alreadyCovered":string[],"additionalValue":string[],"combinationSuggestion":string}]}. ' +
    'Explain WHY they are similar, what the existing idea already covers, what additional value the new idea could contribute, ' +
    'and how complementary features could be combined. Be concise and specific.';
  const user = JSON.stringify({
    newIdea: { title: draft.title, text: draft.body },
    existing: matches.map((m) => ({
      ideaId: m.idea.ideaId,
      title: m.idea.title,
      text: ideaText(m.idea),
      similarity: Number(m.similarity.toFixed(3)),
      signal: m.relationship,
    })),
  });
  const out = await provider.chatJSON({ system, user, effort: 'low' });
  const byId = Object.fromEntries((out.items || []).map((i) => [i.ideaId, i]));
  return matches.map((m) => {
    const e = byId[m.idea.ideaId] || {};
    const fb = demoExplain(draft, m.idea);
    return {
      explanation: e.explanation || fb.explanation,
      sharedAspects: e.sharedAspects || fb.sharedAspects,
      alreadyCovered: e.alreadyCovered || fb.alreadyCovered,
      additionalValue: e.additionalValue || fb.additionalValue,
      combinationSuggestion: e.combinationSuggestion || fb.combinationSuggestion,
    };
  });
}

async function atlasSearch(vector, model, excludeId, limit) {
  const rows = await IdeaEmbedding.aggregate([
    { $vectorSearch: { index: 'idea_embedding_index', path: 'vector', queryVector: vector, numCandidates: 200, limit: limit * 4, filter: { model } } },
    { $project: { idea: 1, score: { $meta: 'vectorSearchScore' } } },
  ]);
  return rows.filter((r) => String(r.idea) !== String(excludeId || ''));
}

/**
 * Find ideas similar to a draft. draft = { title, body } ; returns { method, model, provider, matches[] }
 */
async function findSimilar(draft, { excludeIdeaId, limit = 5, explain = true } = {}) {
  const emb = await embedDraft(draft);
  const model = emb.model;
  const t = thresholdsFor(model);
  const candidates = await Idea.find({ status: { $ne: 'draft' }, ...(excludeIdeaId ? { _id: { $ne: excludeIdeaId } } : {}) })
    .populate('project', 'name code')
    .populate('submittedBy', 'name department');

  let scored = [];
  if (config.ai.vectorSearch === 'atlas' && model !== LOCAL_MODEL) {
    try {
      const rows = await atlasSearch(emb.vector, model, excludeIdeaId, limit);
      const byId = new Map(candidates.map((c) => [String(c._id), c]));
      scored = rows.filter((r) => byId.has(String(r.idea))).map((r) => ({ idea: byId.get(String(r.idea)), similarity: r.score }));
    } catch (e) {
      console.warn(`[ai] Atlas vector search unavailable (${e.message}); using in-app cosine similarity`);
    }
  }
  if (!scored.length) {
    // In-app cosine similarity. Make sure every candidate has an embedding for this model.
    if (model !== LOCAL_MODEL) {
      const existing = await IdeaEmbedding.find({ model, idea: { $in: candidates.map((c) => c._id) } }).select('idea');
      const have = new Set(existing.map((e) => String(e.idea)));
      const missing = candidates.filter((c) => !have.has(String(c._id)));
      if (missing.length) {
        const vectors = await provider.embed(missing.map((c) => `${c.title}\n${ideaText({ ...c.toObject(), title: '' })}`));
        await Promise.all(
          missing.map((c, i) =>
            IdeaEmbedding.findOneAndUpdate({ idea: c._id, model }, { vector: vectors[i], provider: 'openai', dimensions: vectors[i].length }, { upsert: true })
          )
        );
      }
    } else {
      await Promise.all(candidates.map((c) => ensureIdeaEmbedding(c, model)));
    }
    const embs = await IdeaEmbedding.find({ model, idea: { $in: candidates.map((c) => c._id) } });
    const vecById = new Map(embs.map((e) => [String(e.idea), e.vector]));
    scored = candidates
      .filter((c) => vecById.has(String(c._id)))
      .map((c) => ({ idea: c, similarity: Math.max(0, cosine(emb.vector, vecById.get(String(c._id)))) }));
  }

  const newC = detectConcepts(`${draft.title}\n${draft.body}`);
  let matches = scored
    .map((s) => {
      const oldC = detectConcepts(`${s.idea.title}\n${ideaText(s.idea)}`);
      return { ...s, relationship: classify(s.similarity, t, newC, oldC) };
    })
    .filter((m) => m.relationship !== 'unique')
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, limit);

  let explanations = [];
  let explainProvider = 'demo';
  let fallbackReason = emb.fallbackReason;
  if (explain && matches.length) {
    const env = await provider.runWithFallback(
      () => liveExplain(draft, matches),
      () => matches.map((m) => demoExplain(draft, m.idea))
    );
    explanations = env.data;
    explainProvider = env.provider;
    fallbackReason = fallbackReason || env.fallbackReason;
  }

  matches = matches.map((m, i) => ({
    ideaRef: m.idea._id,
    ideaId: m.idea.ideaId,
    title: m.idea.title,
    status: m.idea.status,
    department: m.idea.department,
    project: m.idea.project ? { _id: m.idea.project._id, name: m.idea.project.name } : null,
    submittedBy: m.idea.submittedBy ? m.idea.submittedBy.name : null,
    summary: {
      problemStatement: m.idea.problemStatement,
      proposedSolution: m.idea.proposedSolution,
      expectedImpact: m.idea.expectedImpact,
    },
    similarity: Number(m.similarity.toFixed(4)),
    similarityPct: Math.round(m.similarity * 100),
    relationship: m.relationship,
    ...(explanations[i] || {}),
  }));

  return {
    method: model === LOCAL_MODEL ? 'local' : 'embedding',
    model,
    provider: emb.provider,
    explanationProvider: explainProvider,
    thresholds: t,
    fallbackReason,
    matches,
  };
}

module.exports = { findSimilar, classify, demoExplain };
