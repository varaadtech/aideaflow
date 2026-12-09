/**
 * AI SERVICE 3: business feasibility evaluation.
 * Scores 5 criteria (1–5). The weighted score is always computed here — never trusted from the model.
 * Output is ADVISORY: final decisions are made by human reviewers.
 */
const provider = require('./provider');
const { CRITERIA } = require('../../utils/constants');
const { CONCEPTS } = require('./knowledge');
const { extractSignals, mvpFor } = require('./signals');

const ASSUMED_HOURLY_COST = 50; // USD, used only for clearly-labelled estimates
const DISCLAIMER = 'AI evaluation is advisory. Approval or rejection is decided by human reviewers.';

const clamp = (n) => Math.max(1, Math.min(5, Math.round(Number(n) || 1)));

function weightedScore(criteria) {
  const total = CRITERIA.reduce((sum, c) => sum + (clamp(criteria[c.key]?.score) / 5) * c.weight, 0);
  return Math.round(total * 100);
}

const lbl = (k) => CONCEPTS[k]?.label.toLowerCase() || k;

function demoEvaluate(idea, ctx) {
  const s = extractSignals(idea, ctx);
  const C = {};

  // Business impact
  let bi = 2 + (s.quantified ? 1 : 0) + (s.highValue.length ? 1 : 0) + (s.riskReduction.length ? 0.5 : 0) + (s.strategicHits.length >= 3 ? 0.5 : 0) - (s.vague ? 1 : 0);
  if (s.isFacility) bi = Math.min(bi, 1);
  C.businessImpact = {
    score: clamp(bi),
    explanation: s.isFacility
      ? 'The benefit is primarily employee comfort; no measurable business outcome is described.'
      : `Impact ${s.quantified ? 'is partly quantified' : 'is not quantified'}${s.highValue.length ? ` and targets ${s.highValue.map(lbl).join(', ')}` : ''}.`,
    strengths: [
      s.quantified && `Quantified benefit stated (${[...s.quantities.hours, ...s.quantities.percents, ...s.quantities.money].map((q) => q.text).join(', ')})`,
      s.highValue.length && `Addresses high-value areas: ${s.highValue.map(lbl).join(', ')}`,
      s.riskReduction.length && 'Reduces operational or compliance risk',
    ].filter(Boolean),
    weaknesses: [
      !s.quantified && 'No measurable baseline or target is provided',
      s.vague && 'Expected impact is vague',
      s.isFacility && 'Benefit is subjective and hard to verify',
    ].filter(Boolean),
    recommendations: [
      !s.quantified && 'State a current baseline (hours, incidents, cost) and a target improvement',
      'Name the teams or customers who benefit and how often the problem occurs',
    ].filter(Boolean),
  };

  // Technical feasibility
  let tf = 4 - (s.usesAI ? 1 : 0) - Math.max(0, s.integrations.length - 1) * 0.5 - (s.concepts.has('privacy') ? 0.5 : 0) - (s.hasSolution ? 0 : 0.5);
  if (s.isFacility) tf = 5;
  C.technicalFeasibility = {
    score: clamp(tf),
    explanation: s.isFacility
      ? 'No technical work is required; this is a procurement decision.'
      : `${s.integrations.length ? `Requires integration with ${s.integrations.join(', ')}` : 'Uses largely self-contained components'}${s.usesAI ? '; AI output quality introduces uncertainty' : ''}.`,
    strengths: [
      s.integrations.length <= 1 && !s.isFacility && 'Limited integration surface',
      s.hasSolution && 'Solution approach is described',
      s.isFacility && 'Straightforward to execute',
    ].filter(Boolean),
    weaknesses: [
      s.integrations.length >= 2 && `Multiple integrations (${s.integrations.length}) increase delivery risk`,
      s.usesAI && 'AI accuracy must be validated before relying on output',
      !s.hasSolution && 'Implementation approach is thin',
    ].filter(Boolean),
    recommendations: [
      s.integrations.length >= 2 && 'Start with one integration and add others after the pilot',
      s.usesAI && 'Define an evaluation set and acceptance threshold for AI output',
      !s.hasSolution && 'Describe the components, data sources and owners involved',
    ].filter(Boolean),
  };

  // Cost and effort (higher score = lower cost/effort)
  let ce = 3 + (s.integrations.length <= 1 && !s.usesAI && !s.isFacility ? 1 : 0) - (s.usesAI ? 1 : 0) - (s.integrations.length >= 3 ? 0.5 : 0);
  if (s.estimatedCost !== null) ce += s.estimatedCost <= 5000 ? 0.5 : s.estimatedCost >= 50000 ? -1 : 0;
  if (s.isFacility) ce = 3;
  C.costEffort = {
    score: clamp(ce),
    explanation: `${s.estimatedCost !== null ? `Estimated cost provided ($${s.estimatedCost.toLocaleString()}). ` : 'No cost estimate provided. '}Effort is driven by ${s.usesAI ? 'AI integration and validation' : s.integrations.length ? 'integration work' : 'a small, contained build'}.`,
    strengths: [s.estimatedCost !== null && 'Cost estimate supplied', ce >= 4 && 'Low expected effort'].filter(Boolean),
    weaknesses: [s.estimatedCost === null && 'Cost is unknown', s.isFacility && 'Recurring maintenance/consumables cost', s.usesAI && 'Ongoing model/API costs'].filter(Boolean),
    recommendations: [s.estimatedCost === null && 'Add a rough cost or effort estimate (person-weeks)', 'Scope an MVP to cap initial investment'].filter(Boolean),
  };

  // Strategic alignment
  let sa = 2 + Math.min(s.strategicHits.length, 3) * 0.5 + Math.min(s.goalHits.length, 2) * 0.5;
  if (s.isFacility) sa = 1;
  C.strategicAlignment = {
    score: clamp(sa),
    explanation: s.goalHits.length
      ? `Aligns with project goals around ${s.goalHits.map(lbl).join(', ')}.`
      : s.isFacility ? 'Not linked to the project’s strategic goals.' : 'Partially aligned with organisational priorities; no explicit link to project goals.',
    strengths: [s.goalHits.length && 'Directly supports stated project goals', s.strategicHits.length >= 2 && 'Touches several strategic themes'].filter(Boolean),
    weaknesses: [!s.goalHits.length && 'No explicit link to project strategic goals'].filter(Boolean),
    recommendations: ['Explain which strategic objective or OKR this idea advances'],
  };

  // Innovation and originality
  const overlapPenalty = ['exact_duplicate', 'strong_overlap'].includes(s.maxRelationship) ? 1.5 : ['partial_overlap', 'complementary'].includes(s.maxRelationship) ? 0.5 : 0;
  let inn = 3 + (s.usesAI ? 1 : 0) + (s.distinct.length >= 4 ? 0.5 : 0) - overlapPenalty - (s.vague ? 0.5 : 0);
  if (s.isFacility) inn = 1;
  C.innovation = {
    score: clamp(inn),
    explanation: overlapPenalty
      ? `Overlaps with existing idea${s.relatedIdeaId ? ` ${s.relatedIdeaId}` : 's'} (${Math.round(s.maxSimilarity * 100)}% similarity signal); originality depends on its distinct features.`
      : 'No closely overlapping ideas were found in the repository.',
    strengths: [!overlapPenalty && 'Distinct from existing submissions', s.distinct.length >= 4 && 'Combines several capabilities', s.usesAI && 'Applies AI to a practical workflow'].filter(Boolean),
    weaknesses: [overlapPenalty && 'Similar ideas already exist — differentiation should be explicit'].filter(Boolean),
    recommendations: [overlapPenalty ? 'Clarify what this idea adds beyond related ideas, or consider combining them' : 'Document what makes the approach novel'].filter(Boolean),
  };

  const score = weightedScore(C);
  const sorted = CRITERIA.map((c) => ({ ...c, score: C[c.key].score })).sort((a, b) => b.score - a.score);
  const complexity = C.technicalFeasibility.score >= 4 && C.costEffort.score >= 4 ? 'Low' : C.technicalFeasibility.score <= 2 || C.costEffort.score <= 2 ? 'High' : 'Medium';

  const timeSavings = s.annualHours
    ? { annualHours: Math.round(s.annualHours), estimate: `≈${Math.round(s.annualHours)} hours/year`, basis: `Derived from the submission (${s.quantities.hours.map((h) => h.text).join(', ')}); assumes 48 working weeks/year.`, isEstimate: true }
    : { annualHours: null, estimate: null, basis: 'Not quantified in the submission.', isEstimate: true };

  let costSavings = { estimate: null, basis: 'Not quantified in the submission — no savings figure has been invented.', isEstimate: true };
  if (s.quantities.money.length) costSavings = { estimate: s.quantities.money.map((m) => m.text).join(', '), basis: 'Stated by the submitter (unverified).', isEstimate: true };
  else if (s.quantities.percents.length && s.concepts.has('cost')) costSavings = { estimate: `${s.quantities.percents[0].value}% of the affected spend`, basis: 'Percentage claimed by the submitter; baseline spend not provided, so no absolute figure is estimated.', isEstimate: true };
  else if (s.annualHours) costSavings = { estimate: `≈$${Math.round(s.annualHours * ASSUMED_HOURLY_COST).toLocaleString()}/year`, basis: `Assumption: hours saved valued at $${ASSUMED_HOURLY_COST}/hour loaded cost.`, isEstimate: true };

  let roi = { estimated: false, value: null, assumptions: [], note: 'Insufficient data: ROI requires an estimated cost and a quantified benefit.' };
  if (s.estimatedCost && s.annualHours) {
    const benefit = s.annualHours * ASSUMED_HOURLY_COST;
    roi = {
      estimated: true,
      value: `${Math.round(((benefit - s.estimatedCost) / s.estimatedCost) * 100)}% first-year ROI (estimate)`,
      assumptions: [`$${ASSUMED_HOURLY_COST}/hour loaded cost`, `${Math.round(s.annualHours)} hours/year saved as stated`, `$${s.estimatedCost.toLocaleString()} one-time cost`],
      note: 'Estimate only — not a realized result.',
    };
  }

  const risks = [...new Set([...s.keys.flatMap((k) => CONCEPTS[k].risks), s.vague && 'Benefits are not quantified, so success will be hard to verify', s.maxRelationship !== 'unique' && 'Parallel work with related ideas could duplicate effort'].filter(Boolean))].slice(0, 6);
  const dependencies = [...new Set(s.keys.flatMap((k) => CONCEPTS[k].resources))].slice(0, 6);
  const build = complexity === 'High' ? '4–6 weeks' : complexity === 'Medium' ? '2–4 weeks' : '1–2 weeks';
  const roadmap = [
    { phase: 'Discovery & baseline', duration: '1–2 weeks', activities: ['Confirm problem with affected users', 'Measure the current baseline', 'Agree success metrics'] },
    { phase: 'MVP build', duration: build, activities: [mvpFor(s)] },
    { phase: 'Pilot', duration: '4 weeks', activities: ['Run with one team', 'Collect feedback and measured results'] },
    { phase: 'Scale & measure impact', duration: 'Ongoing', activities: ['Roll out to remaining teams', 'Record realized impact against the baseline'] },
  ];
  const dataSufficiency = s.quantified && s.hasProblem && s.hasSolution ? 'sufficient' : s.quantified || s.hasSolution ? 'partial' : 'insufficient';

  return {
    criteria: C,
    weightedScore: score,
    summary: `${idea.title} receives an advisory score of ${score}/100. Strongest area: ${sorted[0].label.toLowerCase()} (${sorted[0].score}/5); weakest: ${sorted[sorted.length - 1].label.toLowerCase()} (${sorted[sorted.length - 1].score}/5). ${dataSufficiency === 'sufficient' ? 'The submission contains enough detail for a meaningful evaluation.' : 'Some figures are missing, so financial estimates are limited.'}`,
    complexity,
    roi,
    costSavings,
    timeSavings,
    risks,
    dependencies,
    mvp: mvpFor(s),
    roadmap,
    dataSufficiency,
    disclaimer: DISCLAIMER,
  };
}

const EVAL_SYSTEM = `You are a rigorous enterprise innovation evaluator. Evaluate the idea on five criteria, each scored 1-5:
businessImpact (25%), technicalFeasibility (25%), costEffort (20%, higher score = LOWER cost/effort), strategicAlignment (15%), innovation (15%).
Rules:
- Do NOT invent financial savings, ROI, implementation costs or accuracy figures. If the submission lacks data, set estimate fields to null and say so.
- Any estimate must be labelled with explicit assumptions.
- Your evaluation is advisory; never state that the idea is approved or rejected.
Return ONLY JSON with this shape:
{"criteria":{"businessImpact":{"score":1-5,"explanation":"","strengths":[""],"weaknesses":[""],"recommendations":[""]},"technicalFeasibility":{...},"costEffort":{...},"strategicAlignment":{...},"innovation":{...}},
"summary":"","complexity":"Low|Medium|High",
"roi":{"estimated":bool,"value":string|null,"assumptions":[""],"note":""},
"costSavings":{"estimate":string|null,"basis":""},
"timeSavings":{"annualHours":number|null,"estimate":string|null,"basis":""},
"risks":[""],"dependencies":[""],"mvp":"","roadmap":[{"phase":"","duration":"","activities":[""]}],
"dataSufficiency":"sufficient|partial|insufficient"}`;

function sanitize(out, fallback) {
  const criteria = {};
  for (const c of CRITERIA) {
    const v = out?.criteria?.[c.key] || {};
    const fb = fallback.criteria[c.key];
    criteria[c.key] = {
      score: clamp(v.score ?? fb.score),
      explanation: String(v.explanation || fb.explanation),
      strengths: Array.isArray(v.strengths) ? v.strengths.map(String) : fb.strengths,
      weaknesses: Array.isArray(v.weaknesses) ? v.weaknesses.map(String) : fb.weaknesses,
      recommendations: Array.isArray(v.recommendations) ? v.recommendations.map(String) : fb.recommendations,
    };
  }
  const arr = (x, d) => (Array.isArray(x) ? x.map(String) : d);
  return {
    criteria,
    weightedScore: weightedScore(criteria),
    summary: String(out.summary || fallback.summary),
    complexity: ['Low', 'Medium', 'High'].includes(out.complexity) ? out.complexity : fallback.complexity,
    roi: out.roi && typeof out.roi === 'object' ? { estimated: Boolean(out.roi.estimated && out.roi.value), value: out.roi.value || null, assumptions: arr(out.roi.assumptions, []), note: out.roi.note || '' } : fallback.roi,
    costSavings: { ...(out.costSavings || fallback.costSavings), isEstimate: true },
    timeSavings: { ...(out.timeSavings || fallback.timeSavings), isEstimate: true },
    risks: arr(out.risks, fallback.risks),
    dependencies: arr(out.dependencies, fallback.dependencies),
    mvp: String(out.mvp || fallback.mvp),
    roadmap: Array.isArray(out.roadmap) && out.roadmap.length ? out.roadmap : fallback.roadmap,
    dataSufficiency: ['sufficient', 'partial', 'insufficient'].includes(out.dataSufficiency) ? out.dataSufficiency : fallback.dataSufficiency,
    disclaimer: DISCLAIMER,
  };
}

/**
 * ctx = { projectName, strategicGoals, relatedIdeas: [{ideaId,title,similarity,relationship}], maxSimilarity, maxRelationship, relatedIdeaId }
 */
async function evaluateIdea(idea, ctx = {}, opts = {}) {
  const plain = idea.toObject ? idea.toObject() : idea;
  const fallback = () => demoEvaluate(plain, ctx);
  return provider.runWithFallback(
    async () => {
      const out = await provider.chatJSON({
        system: EVAL_SYSTEM,
        user: JSON.stringify({
          idea: {
            title: plain.title, department: plain.department, problemStatement: plain.problemStatement, proposedSolution: plain.proposedSolution,
            expectedImpact: plain.expectedImpact, estimatedCost: plain.estimatedCost ?? null, expectedTimeSavings: plain.expectedTimeSavings, supportingExplanation: plain.supportingExplanation,
          },
          project: { name: ctx.projectName, strategicGoals: ctx.strategicGoals || [] },
          relatedIdeas: ctx.relatedIdeas || [],
        }),
        effort: 'medium',
        maxTokens: 9000,
      });
      return sanitize(out, fallback());
    },
    fallback,
    opts
  );
}

module.exports = { evaluateIdea, weightedScore, demoEvaluate, DISCLAIMER };
