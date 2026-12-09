/**
 * AI SERVICE 1 (part A): semantic embeddings.
 * Live: OpenAI text-embedding-3-small. Demo/fallback: deterministic local concept vector
 * (hashed bag-of-words + domain concept features) — clearly labelled as "local-concept-v1".
 */
const crypto = require('crypto');
const config = require('../../config/env');
const provider = require('./provider');
const { tokenize, detectConcepts, hash } = require('./text');
const { IdeaEmbedding } = require('../../models');

const LOCAL_MODEL = 'local-concept-v1';
const LOCAL_DIMS = 512;
const CONCEPT_WEIGHT = { time: 0.8, test: 1.5 };

function ideaText(idea) {
  return [idea.title, idea.problemStatement, idea.proposedSolution, idea.expectedImpact, idea.supportingExplanation]
    .filter(Boolean)
    .join('\n');
}

function localVector(title, body) {
  const v = new Array(LOCAL_DIMS).fill(0);
  const add = (feature, w) => {
    const h = hash(feature);
    v[h % LOCAL_DIMS] += (h & 0x80000000 ? -1 : 1) * w;
  };
  tokenize(title).forEach((t) => add(`t:${t}`, 1.5));
  tokenize(body).forEach((t) => add(`t:${t}`, 1));
  for (const [c, n] of detectConcepts(`${title}\n${body}`)) add(`c:${c}`, (CONCEPT_WEIGHT[c] || 3) * Math.min(1 + Math.log(n), 2));
  return v;
}

function currentModel() {
  return provider.isLive() ? config.ai.embeddingModel : LOCAL_MODEL;
}

/** Embed arbitrary draft text. Returns { vector, model, provider, fallbackReason } */
async function embedDraft({ title = '', body = '' }) {
  if (provider.isLive()) {
    try {
      const [vector] = await provider.embed([`${title}\n${body}`]);
      return { vector, model: config.ai.embeddingModel, provider: 'openai' };
    } catch (err) {
      const reason = err.response?.data?.error?.message || err.message;
      console.warn(`[ai] embedding failed, using local fallback: ${reason}`);
      return { vector: localVector(title, body), model: LOCAL_MODEL, provider: 'demo', fallbackReason: reason };
    }
  }
  return { vector: localVector(title, body), model: LOCAL_MODEL, provider: 'demo' };
}

/** Ensures an idea has an embedding for the given model; creates/refreshes it if the text changed. */
async function ensureIdeaEmbedding(idea, model = currentModel()) {
  const body = ideaText({ ...idea.toObject?.() ?? idea, title: '' });
  const textHash = crypto.createHash('sha1').update(`${idea.title}\n${body}`).digest('hex');
  const existing = await IdeaEmbedding.findOne({ where: { ideaId: idea._id, model } });
  if (existing && existing.textHash === textHash) return existing;
  let vector;
  let prov = 'demo';
  if (model === LOCAL_MODEL) vector = localVector(idea.title, body);
  else {
    [vector] = await provider.embed([`${idea.title}\n${body}`]);
    prov = 'openai';
  }
  const values = { vector, provider: prov, dimensions: vector.length, textHash };
  if (existing) return existing.update(values);
  return IdeaEmbedding.create({ idea: idea._id, model, ...values });
}

module.exports = { embedDraft, ensureIdeaEmbedding, ideaText, localVector, currentModel, LOCAL_MODEL };
