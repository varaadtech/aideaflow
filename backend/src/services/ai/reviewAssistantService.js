/**
 * AI SERVICE 4: review assistant. Helps reviewers; never approves or rejects.
 */
const provider = require('./provider');
const { CRITERIA } = require('../../utils/constants');
const { CONCEPTS } = require('./knowledge');
const { extractSignals } = require('./signals');
const { firstSentence, detectConcepts } = require('./text');

const POSITIVE = ['great', 'good', 'strong', 'valuable', 'approve', 'support', 'promising', 'useful', 'clear'];
const NEGATIVE = ['unclear', 'vague', 'expensive', 'risk', 'concern', 'duplicate', 'missing', 'reject', 'not', 'lack', 'weak'];

function demoAssist(idea, evaluation, reviewerInputs) {
  const s = extractSignals(idea);
  const ev = evaluation || {};
  const crit = CRITERIA.map((c) => ({ ...c, data: ev.criteria?.[c.key] })).filter((c) => c.data);
  const sorted = [...crit].sort((a, b) => b.data.score - a.data.score);
  const unanswered = [
    !s.quantified && 'What is the measured baseline today, and what target improvement is expected?',
    idea.estimatedCost == null && 'What is the expected cost or effort (person-weeks) to deliver an MVP?',
    !s.hasSolution && 'How exactly would the solution work — which systems, data and owners are involved?',
    s.integrations.length >= 2 && `Which of the integrations (${s.integrations.join(', ')}) is essential for the first release?`,
    s.usesAI && 'How will AI output quality be measured and who validates it?',
    s.concepts.has('privacy') && 'Which data classifications are in scope and who signs off on compliance?',
  ].filter(Boolean);
  const conceptQs = s.keys.filter((k) => CONCEPTS[k].kpis.length).slice(0, 2).map((k) => `How will you measure “${CONCEPTS[k].kpis[0]}” before and after?`);

  const text = reviewerInputs.map((r) => r.text).join(' ').toLowerCase();
  let alignment = 'no_reviewer_input';
  const notes = [];
  if (text.trim()) {
    const pos = POSITIVE.filter((w) => text.includes(w)).length;
    const neg = NEGATIVE.filter((w) => text.includes(` ${w}`) || text.startsWith(w)).length;
    const reviewerTone = pos - neg;
    const aiTone = (ev.weightedScore ?? 50) >= 65 ? 1 : (ev.weightedScore ?? 50) < 50 ? -1 : 0;
    alignment = Math.sign(reviewerTone) === aiTone ? 'aligned' : reviewerTone > aiTone ? 'reviewer_more_positive' : 'reviewer_more_critical';
    const commentConcepts = detectConcepts(text);
    const shared = [...commentConcepts.keys()].filter((k) => s.concepts.has(k)).map((k) => CONCEPTS[k].label);
    if (shared.length) notes.push(`Reviewer comments and AI analysis both focus on: ${shared.join(', ')}.`);
    if (alignment === 'reviewer_more_positive') notes.push('Reviewers appear more positive than the AI score — check whether reviewers have context the submission lacks.');
    if (alignment === 'reviewer_more_critical') notes.push('Reviewers appear more critical than the AI score — the AI may be over-crediting stated (unverified) benefits.');
    if (alignment === 'aligned') notes.push('Reviewer sentiment is broadly consistent with the AI evaluation.');
  }

  return {
    summary: `${idea.title}: ${firstSentence(idea.problemStatement || idea.proposedSolution, 180)} Proposed approach: ${firstSentence(idea.proposedSolution, 160)}`,
    strengths: sorted.slice(0, 2).flatMap((c) => [`${c.label} (${c.data.score}/5): ${c.data.explanation}`]),
    weaknesses: sorted.slice(-2).reverse().map((c) => `${c.label} (${c.data.score}/5): ${(c.data.weaknesses && c.data.weaknesses[0]) || c.data.explanation}`),
    unansweredQuestions: unanswered,
    questionsForEmployee: [...unanswered.slice(0, 3), ...conceptQs].slice(0, 5),
    reviewerVsAI: { alignment, notes },
    focusAreas: (ev.risks || []).slice(0, 3),
    disclaimer: 'The review assistant supports your judgement. It does not approve or reject ideas.',
  };
}

async function assistReview(idea, evaluation, reviewerInputs = []) {
  const plain = idea.toObject ? idea.toObject() : idea;
  const fallback = () => demoAssist(plain, evaluation, reviewerInputs);
  return provider.runWithFallback(async () => {
    const out = await provider.chatJSON({
      system:
        'You assist a human reviewer evaluating an employee idea. You must NEVER approve or reject. Return ONLY JSON: ' +
        '{"summary":"","strengths":[""],"weaknesses":[""],"unansweredQuestions":[""],"questionsForEmployee":[""],' +
        '"reviewerVsAI":{"alignment":"aligned|reviewer_more_positive|reviewer_more_critical|no_reviewer_input","notes":[""]},"focusAreas":[""]}',
      user: JSON.stringify({ idea: plain, aiEvaluation: evaluation, reviewerComments: reviewerInputs }),
      effort: 'low',
    });
    return { ...fallback(), ...out, disclaimer: 'The review assistant supports your judgement. It does not approve or reject ideas.' };
  }, fallback);
}

module.exports = { assistReview };
