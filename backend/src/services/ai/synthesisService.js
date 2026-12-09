/**
 * AI SERVICE 2: idea synthesis & improvement (live suggestions while typing, quality check).
 */
const provider = require('./provider');
const { CONCEPTS } = require('./knowledge');
const { extractSignals, mvpFor, GENERIC } = require('./signals');

/** Rule-based quality check — instant, deterministic, runs in every mode. */
function qualityCheck(draft) {
  const s = extractSignals(draft);
  const titleWords = String(draft.title || '').trim().split(/\s+/).filter(Boolean).length;
  const checks = [
    { key: 'title', label: 'Descriptive title', passed: titleWords >= 3, field: 'title', message: 'A title of a few words that names the outcome helps reviewers scan ideas quickly.' },
    { key: 'problem', label: 'Clear problem statement', passed: s.hasProblem, field: 'problemStatement', message: 'Describe who is affected, what goes wrong today and how often it happens.' },
    { key: 'solution', label: 'Implementation approach', passed: s.hasSolution, field: 'proposedSolution', message: 'Explain how the solution would work — main components, tools or process changes.' },
    { key: 'impact', label: 'Expected impact stated', passed: s.hasImpact, field: 'expectedImpact', message: 'Add the result you expect: time saved, errors avoided, cost reduced or risk lowered.' },
    { key: 'quantified', label: 'Impact is measurable', passed: s.quantified, field: 'expectedImpact', message: 'Numbers make impact verifiable — e.g. “saves ~5 hours/week” or “cuts errors by 20%”.' },
    { key: 'value', label: 'Business value is clear', passed: s.mentionsValue && !s.vague, field: 'expectedImpact', message: 'Connect the idea to business value such as cost, quality, compliance or customer outcomes.' },
  ];
  const passed = checks.filter((c) => c.passed).length;
  return {
    score: Math.round((passed / checks.length) * 100),
    checks: checks.map(({ key, label, passed: p }) => ({ key, label, passed: p })),
    issues: checks.filter((c) => !c.passed).map((c) => ({ field: c.field, severity: ['problem', 'solution', 'impact'].includes(c.key) ? 'missing' : 'tip', label: c.label, message: c.message })),
    method: 'rule-based',
  };
}

function demoSuggestions(draft, related = []) {
  const s = extractSignals(draft);
  const keys = s.keys.filter((k) => !GENERIC.has(k));
  const kpis = [...new Set(s.keys.flatMap((k) => CONCEPTS[k].kpis))];
  const mvp = mvpFor(s);
  const problem = String(draft.problemStatement || '').trim();
  const solution = String(draft.proposedSolution || '').trim();
  const impact = String(draft.expectedImpact || '').trim();
  const dept = draft.department ? `${draft.department} team members` : 'the affected teams';
  const end = (t) => (t && !/[.!?]$/.test(t) ? `${t}.` : t);

  return {
    problemStatement: {
      assessment: s.hasProblem ? (s.quantified ? 'Clear and quantified.' : 'Clear, but the size of the problem is not measured.') : 'Too brief for reviewers to judge the problem.',
      suggestion: s.quantified ? 'Mention who is affected and how often the issue occurs.' : 'Quantify the pain: how often it happens, how many people it affects and the time or cost lost.',
      improvedText: `${end(problem || draft.title || 'Describe the problem')} This affects ${dept} regularly and currently costs an estimated [X hours per week / Y incidents per month] — replace with your measured baseline.`,
    },
    proposedSolution: {
      assessment: s.hasSolution ? 'The approach is described.' : 'The approach needs more detail.',
      suggestion: 'Describe the smallest version that works (MVP) and how it rolls out.',
      improvedText: `${end(solution || 'Describe the solution')} MVP: ${mvp} Rollout: pilot with one team, review measured results, then expand.`,
    },
    expectedImpact: {
      assessment: s.quantified ? 'Impact includes a measurable figure.' : 'Impact is not measurable yet.',
      suggestion: 'State a baseline, a target and the metric you will track.',
      improvedText: s.quantified
        ? `${end(impact)} Success will be tracked through ${kpis[0] ? kpis[0].toLowerCase() : 'a defined KPI'}, measured against a 2-week baseline before rollout.`
        : `${end(impact || 'Describe the expected impact')} Target: [X]% improvement in ${kpis[0] ? kpis[0].toLowerCase() : 'the primary metric'} within 3 months of rollout, measured against a 2-week baseline.`,
    },
    complexityReduction: [
      s.integrations.length >= 2 ? `Start with a single integration (${s.integrations[0]}) and add ${s.integrations.slice(1).join(', ')} later` : 'Keep the first release to one team and one workflow',
      s.usesAI ? 'Keep a human approval step for AI output instead of full automation at first' : 'Reuse existing tools and platforms before building custom components',
      'Use configuration over custom code where possible',
    ],
    mvp,
    implementationApproach: ['Validate the problem and baseline with 3–5 affected users', 'Build the MVP in a time-boxed sprint', 'Pilot, measure, then decide on scale-up'],
    risks: [...new Set([...s.keys.flatMap((k) => CONCEPTS[k].risks), s.vague && 'Without measurable targets it will be hard to prove success'].filter(Boolean))].slice(0, 5),
    resources: [...new Set(s.keys.flatMap((k) => CONCEPTS[k].resources))].slice(0, 5),
    successMetrics: kpis.slice(0, 5).length ? kpis.slice(0, 5) : ['Hours saved per month (measured)', 'User adoption rate'],
    businessOutcomes: [
      s.concepts.has('cost') && 'Lower operating or cloud spend',
      (s.concepts.has('time') || s.annualHours) && 'Recovered engineering/operational hours',
      s.concepts.has('privacy') && 'Reduced privacy and compliance risk',
      s.concepts.has('billing') && 'Fewer invoice disputes and faster collections',
      (s.concepts.has('db') || s.concepts.has('cicd')) && 'Fewer production incidents and faster delivery',
      s.concepts.has('conflict') && 'Fewer cross-team collisions and delays',
    ].filter(Boolean).concat(keys.length ? [] : ['Clarify the business outcome this idea targets']),
    mergeOpportunities: related
      .filter((r) => ['complementary', 'partial_overlap', 'strong_overlap'].includes(r.relationship))
      .map((r) => `${r.ideaId} “${r.title}” (${r.similarityPct}% similar) — ${r.combinationSuggestion || 'consider combining complementary features.'}`),
  };
}

const SUGGEST_SYSTEM = `You are an innovation coach helping an employee improve an idea before submission. Be practical and specific.
Never invent facts or figures about the organisation; when a number is needed, use a clearly marked placeholder like [X hours/week].
Return ONLY JSON:
{"problemStatement":{"assessment":"","suggestion":"","improvedText":""},
"proposedSolution":{"assessment":"","suggestion":"","improvedText":""},
"expectedImpact":{"assessment":"","suggestion":"","improvedText":""},
"complexityReduction":[""],"mvp":"","implementationApproach":[""],"risks":[""],"resources":[""],
"successMetrics":[""],"businessOutcomes":[""],"mergeOpportunities":[""]}
improvedText fields must be ready-to-use rewrites of the employee's own text, keeping their intent.`;

async function generateSuggestions(draft, related = []) {
  const fallback = () => demoSuggestions(draft, related);
  return provider.runWithFallback(async () => {
    const out = await provider.chatJSON({
      system: SUGGEST_SYSTEM,
      user: JSON.stringify({
        draft: {
          title: draft.title, department: draft.department, problemStatement: draft.problemStatement, proposedSolution: draft.proposedSolution,
          expectedImpact: draft.expectedImpact, estimatedCost: draft.estimatedCost ?? null, expectedTimeSavings: draft.expectedTimeSavings, supportingExplanation: draft.supportingExplanation,
        },
        relatedIdeas: related.map((r) => ({ ideaId: r.ideaId, title: r.title, similarityPct: r.similarityPct, relationship: r.relationship })),
      }),
      effort: 'low',
    });
    const fb = fallback();
    const merged = { ...fb, ...out };
    for (const k of ['problemStatement', 'proposedSolution', 'expectedImpact']) merged[k] = { ...fb[k], ...(out[k] || {}) };
    return merged;
  }, fallback);
}

module.exports = { qualityCheck, generateSuggestions, demoSuggestions };
