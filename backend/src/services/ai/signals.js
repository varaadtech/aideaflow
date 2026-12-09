/** Shared, explainable signals extracted from an idea — used by the deterministic demo AI services. */
const { CONCEPTS, INTEGRATION_TERMS, VAGUE_IMPACTS } = require('./knowledge');
const { detectConcepts, extractQuantities, annualHours, normalize } = require('./text');

const GENERIC = new Set(['time', 'test']);
const HIGH_VALUE = new Set(['cost', 'privacy', 'billing', 'db', 'cicd', 'unittest', 'release', 'review']);
const RISK_REDUCTION = new Set(['privacy', 'db']);
const VALUE_WORDS = ['cost', 'time', 'hour', 'revenue', 'risk', 'quality', 'customer', 'compliance', 'error', 'productiv', 'dispute', 'saving', 'privacy', 'incident', 'collision', 'faster', 'reduce', 'prevent', 'eliminat'];

function extractSignals(idea, ctx = {}) {
  const f = (k) => String(idea[k] || '');
  const text = [f('title'), f('problemStatement'), f('proposedSolution'), f('expectedImpact'), f('expectedTimeSavings'), f('supportingExplanation')].join('\n');
  const norm = normalize(text);
  const concepts = detectConcepts(text);
  const keys = [...concepts.keys()];
  const impactText = normalize(`${f('expectedImpact')} ${f('expectedTimeSavings')}`);
  const q = extractQuantities(`${f('expectedImpact')} ${f('expectedTimeSavings')} ${f('supportingExplanation')} ${f('problemStatement')}`);
  const quantified = q.hours.length + q.percents.length + q.money.length > 0;
  const vague = !quantified && (impactText.length < 25 || VAGUE_IMPACTS.some((v) => impactText.includes(v)));
  const integrations = INTEGRATION_TERMS.filter((t) => norm.includes(t));
  const goalConcepts = detectConcepts((ctx.strategicGoals || []).join('. '));
  const strategicHits = keys.filter((k) => CONCEPTS[k]?.strategic && !GENERIC.has(k));
  const goalHits = keys.filter((k) => goalConcepts.has(k) && !GENERIC.has(k));
  const isFacility = (concepts.has('facility') || concepts.has('wellbeing')) && strategicHits.length <= 1;
  return {
    text,
    concepts,
    keys,
    distinct: keys.filter((k) => !GENERIC.has(k)),
    quantities: q,
    annualHours: annualHours(q),
    quantified,
    vague,
    integrations,
    hasProblem: f('problemStatement').trim().length >= 40,
    hasSolution: f('proposedSolution').trim().length >= 40,
    hasImpact: f('expectedImpact').trim().length >= 10,
    mentionsValue: VALUE_WORDS.some((w) => impactText.includes(w)),
    highValue: keys.filter((k) => HIGH_VALUE.has(k)),
    riskReduction: keys.filter((k) => RISK_REDUCTION.has(k)),
    strategicHits,
    goalHits,
    isFacility,
    usesAI: concepts.has('ai'),
    estimatedCost: typeof idea.estimatedCost === 'number' ? idea.estimatedCost : null,
    maxSimilarity: ctx.maxSimilarity || 0,
    maxRelationship: ctx.maxRelationship || 'unique',
    relatedIdeaId: ctx.relatedIdeaId,
  };
}

const MVP_TEMPLATES = [
  ['privacy', 'A masking job for the 5 most sensitive columns (emails, phone numbers, ID fields) on one database clone, plus a validation report proving no raw values remain.'],
  ['db', 'A pull-request check that flags the three highest-risk migration patterns (missing indexes, table-locking ALTER statements, missing rollback scripts) as advisory comments on one repository.'],
  ['cicd', 'A single pipeline gate that checks an environment lock before deploying to one staging environment, running in log-only mode for two weeks before enforcing.'],
  ['reserve', 'A minimal reservation service for 2–3 shared staging environments with fixed time blocks, a simple book/release command and an idle auto-release rule, piloted with one squad for four weeks.'],
  ['billing', 'A weekly report comparing HRMS leave records with the billing sheet of one client account, flagging mismatches for PMO review before invoicing.'],
  ['leave', 'A weekly report comparing out-of-office signals with HRMS leave records for one team, flagging mismatches for review.'],
  ['unittest', 'Generate tests for one legacy module, then measure coverage gain and the share of generated tests accepted after human review.'],
  ['ai', 'A narrowly scoped AI assistant for one workflow, with human approval of every output and an evaluation set to measure quality.'],
  ['facility', 'A one-month trial (rented or leased equipment) with a usage count and a short satisfaction survey before any purchase.'],
];

function mvpFor(s) {
  const hit = MVP_TEMPLATES.find(([k]) => s.concepts.has(k));
  return hit ? hit[1] : 'Deliver the smallest version that solves the core problem for one team, with a baseline measurement before and after.';
}

module.exports = { extractSignals, mvpFor, GENERIC };
