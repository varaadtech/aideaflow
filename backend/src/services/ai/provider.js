/**
 * AI provider abstraction. All model calls go through here so another provider
 * (Azure OpenAI, Anthropic, local models) can be added by implementing chatJSON/embed.
 */
const axios = require('axios');
const config = require('../../config/env');

const ai = config.ai;

let forcedDemo = false;
/** Used by the seed script to keep sample data deterministic. */
function setForcedDemo(v) {
  forcedDemo = Boolean(v);
}

function isLive() {
  if (forcedDemo || ai.mode === 'demo') return false;
  return Boolean(ai.apiKey);
}

function status() {
  const live = isLive();
  let reason = '';
  if (ai.mode === 'demo') reason = 'AI_MODE=demo';
  else if (!ai.apiKey) reason = 'OPENAI_API_KEY not configured';
  return {
    mode: live ? 'live' : 'demo',
    provider: live ? 'openai' : 'demo',
    reasoningModel: live ? ai.reasoningModel : 'demo-deterministic-v1',
    embeddingModel: live ? ai.embeddingModel : 'local-concept-v1',
    vectorSearch: 'app', // cosine similarity computed in the API over idea_embeddings
    reason,
  };
}

const client = () =>
  axios.create({
    baseURL: ai.baseUrl,
    timeout: ai.timeoutMs,
    headers: { Authorization: `Bearer ${ai.apiKey}`, 'Content-Type': 'application/json' },
  });

function extractJSON(text) {
  try {
    return JSON.parse(text);
  } catch {
    const m = text && text.match(/\{[\s\S]*\}/);
    if (m) return JSON.parse(m[0]);
    throw new Error('Model did not return valid JSON');
  }
}

/** Chat completion that must return a JSON object. */
async function chatJSON({ system, user, effort = 'low', maxTokens = 6000 }) {
  const body = {
    model: ai.reasoningModel,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    response_format: { type: 'json_object' },
    max_completion_tokens: maxTokens,
  };
  if (/^(gpt-5|o\d)/.test(ai.reasoningModel)) body.reasoning_effort = effort;
  const { data } = await client().post('/chat/completions', body);
  const content = data?.choices?.[0]?.message?.content;
  if (!content) throw new Error('Empty response from model');
  return extractJSON(content);
}

/** Embeds an array of strings. Returns number[][] */
async function embed(texts) {
  const { data } = await client().post('/embeddings', { model: ai.embeddingModel, input: texts });
  return data.data.sort((a, b) => a.index - b.index).map((d) => d.embedding);
}

/**
 * Runs the live implementation when available, otherwise (or on failure) the deterministic
 * demo implementation. The returned envelope always says which one produced the result.
 */
async function runWithFallback(liveFn, demoFn, { forceDemo = false } = {}) {
  if (isLive() && !forceDemo) {
    try {
      const data = await liveFn();
      return { provider: 'openai', model: ai.reasoningModel, data };
    } catch (err) {
      const reason = err.response?.data?.error?.message || err.message;
      console.warn(`[ai] live call failed, using demo fallback: ${reason}`);
      return { provider: 'demo', model: 'demo-deterministic-v1', fallbackReason: reason, data: await demoFn() };
    }
  }
  return { provider: 'demo', model: 'demo-deterministic-v1', data: await demoFn() };
}

module.exports = { setForcedDemo, isLive, status, chatJSON, embed, runWithFallback };
