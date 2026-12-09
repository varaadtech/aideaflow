/**
 * AI SERVICE 5: impact analysis. Numbers are calculated deterministically from recorded metrics;
 * the narrative is AI-generated (or templated in demo mode) and labelled as such.
 * Only VERIFIED actual values count as realized impact.
 */
const provider = require('./provider');

function computeImpact({ implementation, milestones = [], metrics = [], evaluation }) {
  const rows = metrics.map((m) => {
    const hasPlan = typeof m.planned === 'number' && m.planned !== 0;
    const hasActual = typeof m.actual === 'number';
    return {
      _id: m._id,
      key: m.key,
      label: m.label,
      unit: m.unit,
      planned: m.planned,
      actual: m.actual,
      verified: m.verified,
      realizationPct: hasPlan && hasActual ? Math.round((m.actual / m.planned) * 100) : null,
      state: !hasActual ? 'not_measured' : m.verified ? 'verified' : 'reported_unverified',
    };
  });
  const sum = (key, filter) => rows.filter(filter).reduce((s, r) => s + (Number(r[key]) || 0), 0);
  const isCost = (r) => r.key === 'cost_savings';
  const isHours = (r) => r.key === 'hours_saved';
  const done = milestones.filter((m) => m.status === 'completed').length;
  const overdue = milestones.filter((m) => m.status !== 'completed' && m.dueDate && new Date(m.dueDate) < new Date()).length;
  const scheduleStatus =
    implementation?.status === 'completed' ? 'completed'
      : implementation?.targetDate && new Date(implementation.targetDate) < new Date() ? 'delayed'
      : overdue ? 'at_risk' : 'on_track';
  const measured = rows.filter((r) => r.realizationPct !== null && r.verified);
  return {
    metrics: rows,
    totals: {
      plannedCostSavings: sum('planned', isCost),
      realizedCostSavings: sum('actual', (r) => isCost(r) && r.verified),
      reportedUnverifiedCostSavings: sum('actual', (r) => isCost(r) && !r.verified),
      plannedHours: sum('planned', isHours),
      realizedHours: sum('actual', (r) => isHours(r) && r.verified),
    },
    overallRealizationPct: measured.length ? Math.round(measured.reduce((s, r) => s + Math.min(r.realizationPct, 150), 0) / measured.length) : null,
    milestoneProgress: { total: milestones.length, completed: done, overdue, pct: milestones.length ? Math.round((done / milestones.length) * 100) : 0 },
    scheduleStatus,
    aiEstimate: evaluation ? { timeSavings: evaluation.timeSavings, costSavings: evaluation.costSavings, roi: evaluation.roi } : null,
  };
}

function demoNarrative(calc, idea) {
  const notes = [];
  const { totals } = calc;
  if (calc.overallRealizationPct !== null) notes.push(`Verified metrics show ${calc.overallRealizationPct}% average realization against plan.`);
  else notes.push('No verified actual results recorded yet — impact remains an estimate.');
  if (totals.reportedUnverifiedCostSavings) notes.push(`$${totals.reportedUnverifiedCostSavings.toLocaleString()} in reported savings is awaiting verification and is not counted as realized.`);
  if (calc.milestoneProgress.overdue) notes.push(`${calc.milestoneProgress.overdue} milestone(s) are overdue.`);
  calc.metrics.filter((m) => m.realizationPct !== null && m.realizationPct < 80).forEach((m) => notes.push(`“${m.label}” is at ${m.realizationPct}% of target — review assumptions or remaining rollout.`));
  calc.metrics.filter((m) => m.realizationPct !== null && m.realizationPct >= 100).forEach((m) => notes.push(`“${m.label}” met or exceeded its target (${m.realizationPct}%).`));
  return { headline: `${idea.title}: ${calc.scheduleStatus.replace('_', ' ')}`, insights: notes };
}

async function analyzeImpact(input, idea) {
  const calc = computeImpact(input);
  const env = await provider.runWithFallback(
    async () => {
      const out = await provider.chatJSON({
        system:
          'You analyse implementation impact. Use ONLY the provided numbers; never invent results. Distinguish verified realized results from estimates and unverified reports. ' +
          'Return ONLY JSON {"headline":"","insights":[""]}.',
        user: JSON.stringify({ idea: { title: idea.title, expectedImpact: idea.expectedImpact }, calculation: calc }),
        effort: 'low',
      });
      return { headline: String(out.headline || ''), insights: Array.isArray(out.insights) ? out.insights.map(String) : [] };
    },
    () => demoNarrative(calc, idea)
  );
  return { calculation: calc, narrative: { ...env.data, provider: env.provider, model: env.model, fallbackReason: env.fallbackReason, label: 'AI-generated insight (not a measured result)' } };
}

module.exports = { computeImpact, analyzeImpact };
