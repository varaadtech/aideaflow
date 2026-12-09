import { useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Gauge, ShieldAlert, Lightbulb, Map, Target, Coins, Clock, TrendingUp, CheckCircle2, XCircle, ArrowRight, MessageSquare,
  Send, GitMerge, Link2, Info, CircleDot, Reply, Layers, AlertTriangle,
} from 'lucide-react';
import { api, errorText } from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  AIBadge, Avatar, BulletList, Card, CardHeader, EmptyState, ProgressBar, RelationBadge, ScoreBars, ScoreRing, SectionTitle, StatusBadge, cx, Badge, ImplBadge,
} from './ui';
import { CRITERIA, REVIEW_ACTION, STATUS, fmtDate, fmtDateTime, money, num, timeAgo, MILESTONE_STATUS } from '../utils/format';

export const ideaLink = (role, id) => (role === 'admin' ? `/admin/ideas/${id}` : role === 'reviewer' ? `/reviewer/ideas/${id}` : `/employee/ideas/${id}`);

/* ───────────── Idea list ───────────── */
export function IdeaTable({ ideas, showSubmitter, showProject = true, emptyTitle = 'No ideas found', emptyMessage, linkFor }) {
  const { user } = useAuth();
  if (!ideas?.length) return <EmptyState icon={Lightbulb} title={emptyTitle} message={emptyMessage} />;
  const to = linkFor || ((i) => ideaLink(user.role, i._id));
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-sm">
        <thead>
          <tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-slate-400">
            <th className="px-5 py-3">Idea</th>
            {showSubmitter && <th className="px-3 py-3">Submitted by</th>}
            {showProject && <th className="px-3 py-3">Project</th>}
            <th className="px-3 py-3">Submitted</th>
            <th className="px-3 py-3 text-center">AI score</th>
            <th className="px-3 py-3">Status</th>
            <th className="px-3 py-3 text-center">Comments</th>
            <th className="px-5 py-3">Updated</th>
          </tr>
        </thead>
        <tbody>
          {ideas.map((i) => (
            <tr key={i._id} className="group border-b border-slate-50 transition hover:bg-brand-50/30">
              <td className="px-5 py-3">
                <Link to={to(i)} className="block">
                  <div className="font-mono text-[11px] text-slate-400">{i.ideaId}</div>
                  <div className="font-semibold text-slate-800 group-hover:text-brand-700">{i.title}</div>
                  <div className="text-xs text-slate-400">{i.department}</div>
                </Link>
              </td>
              {showSubmitter && <td className="px-3 py-3 text-slate-600">{i.submittedBy?.name}</td>}
              {showProject && <td className="px-3 py-3 text-slate-600">{i.project?.name}</td>}
              <td className="px-3 py-3 text-slate-500">{fmtDate(i.submittedAt || i.createdAt)}</td>
              <td className="px-3 py-3"><div className="flex justify-center"><ScoreRing score={i.aiScore} size={38} stroke={4} /></div></td>
              <td className="px-3 py-3">
                <StatusBadge status={i.status} />
                {i.implementation && ['in_implementation', 'approved'].includes(i.status) && <div className="mt-1 w-24"><ProgressBar value={i.implementation.progress} /></div>}
              </td>
              <td className="px-3 py-3 text-center text-slate-500"><span className="inline-flex items-center gap-1"><MessageSquare size={13} />{i.commentsCount ?? 0}</span></td>
              <td className="px-5 py-3 text-xs text-slate-500">{timeAgo(i.updatedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ───────────── Idea body ───────────── */
export function IdeaBody({ idea }) {
  const rows = [
    ['Problem statement', idea.problemStatement],
    ['Proposed solution', idea.proposedSolution],
    ['Expected business impact', idea.expectedImpact],
    ['Supporting explanation', idea.supportingExplanation],
  ].filter(([, v]) => v);
  return (
    <div className="space-y-5">
      {rows.map(([k, v]) => (
        <div key={k}>
          <SectionTitle>{k}</SectionTitle>
          <p className="whitespace-pre-line text-[15px] leading-relaxed text-slate-700">{v}</p>
        </div>
      ))}
      <div className="grid gap-3 sm:grid-cols-3">
        <Meta label="Estimated cost" value={idea.estimatedCost != null ? money(idea.estimatedCost) : 'Not provided'} />
        <Meta label="Expected time savings" value={idea.expectedTimeSavings || 'Not provided'} />
        <Meta label="Submitted" value={fmtDate(idea.submittedAt)} />
      </div>
    </div>
  );
}

export function Meta({ label, value, className }) {
  return (
    <div className={cx('rounded-xl bg-slate-50 px-3.5 py-2.5', className)}>
      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</div>
      <div className="mt-0.5 text-sm font-medium text-slate-800">{value}</div>
    </div>
  );
}

/* ───────────── AI evaluation ───────────── */
export function AIEvaluationPanel({ analysis, onReevaluate, busy, compact }) {
  const [open, setOpen] = useState(compact ? null : 'businessImpact');
  if (!analysis) return <EmptyState icon={Gauge} title="No AI evaluation yet" message="The evaluation runs automatically when the idea is submitted." action={onReevaluate && <button className="btn-secondary btn-sm" onClick={onReevaluate} disabled={busy}>Run evaluation</button>} />;
  const ev = analysis.result;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-5 rounded-2xl bg-gradient-to-br from-brand-50 via-white to-glow-50 p-4 ring-1 ring-brand-100">
        <ScoreRing score={ev.weightedScore} size={88} stroke={8} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <div className="font-semibold text-slate-900">Weighted AI score</div>
            <AIBadge provider={analysis.provider} model={analysis.model} fallbackReason={analysis.fallbackReason} />
            <Badge>Complexity: {ev.complexity}</Badge>
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{ev.summary}</p>
          <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-500"><Info size={12} /> {ev.disclaimer}</div>
        </div>
        {onReevaluate && <button className="btn-secondary btn-sm" onClick={onReevaluate} disabled={busy}>{busy ? 'Analysing…' : 'Re-run AI'}</button>}
      </div>

      <div className="divide-y divide-slate-100 rounded-2xl ring-1 ring-slate-200">
        {CRITERIA.map((c) => {
          const d = ev.criteria?.[c.key];
          if (!d) return null;
          const isOpen = open === c.key;
          return (
            <div key={c.key}>
              <button className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50" onClick={() => setOpen(isOpen ? null : c.key)}>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-slate-800">{c.label} <span className="font-normal text-slate-400">· {c.weight}%</span></div>
                  {c.hint && <div className="text-[11px] text-slate-400">{c.hint}</div>}
                </div>
                <ScoreBars score={d.score} />
                <div className="w-8 text-right text-sm font-bold text-slate-900">{d.score}/5</div>
              </button>
              {isOpen && (
                <div className="animate-fade-in space-y-3 bg-slate-50/60 px-4 pb-4 pt-1">
                  <p className="text-sm text-slate-600">{d.explanation}</p>
                  <div className="grid gap-4 md:grid-cols-3">
                    <div><SectionTitle icon={CheckCircle2}>Strengths</SectionTitle><BulletList items={d.strengths} tone="emerald" /></div>
                    <div><SectionTitle icon={XCircle}>Weaknesses</SectionTitle><BulletList items={d.weaknesses} tone="rose" /></div>
                    <div><SectionTitle icon={ArrowRight}>Recommendations</SectionTitle><BulletList items={d.recommendations} tone="brand" /></div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {!compact && (
        <>
          <div className="grid gap-3 md:grid-cols-3">
            <EstimateCard icon={Clock} label="Expected time savings" value={ev.timeSavings?.estimate} basis={ev.timeSavings?.basis} />
            <EstimateCard icon={Coins} label="Potential cost savings" value={ev.costSavings?.estimate} basis={ev.costSavings?.basis} />
            <EstimateCard icon={TrendingUp} label="Expected ROI" value={ev.roi?.estimated ? ev.roi.value : null} basis={ev.roi?.estimated ? `Assumptions: ${ev.roi.assumptions.join('; ')}` : ev.roi?.note} />
          </div>
          <div className="grid gap-5 md:grid-cols-2">
            <div><SectionTitle icon={ShieldAlert}>Risks</SectionTitle><BulletList items={ev.risks} tone="rose" /></div>
            <div><SectionTitle icon={Layers}>Dependencies & resources</SectionTitle><BulletList items={ev.dependencies} /></div>
          </div>
          <div className="rounded-2xl bg-emerald-50/60 p-4 ring-1 ring-emerald-100">
            <SectionTitle icon={Target}>Suggested MVP</SectionTitle>
            <p className="text-sm text-slate-700">{ev.mvp}</p>
          </div>
          <div>
            <SectionTitle icon={Map}>Suggested implementation roadmap</SectionTitle>
            <ol className="grid gap-3 md:grid-cols-4">
              {(ev.roadmap || []).map((p, i) => (
                <li key={i} className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">{i + 1}</span>
                    <span className="text-sm font-semibold text-slate-800">{p.phase}</span>
                  </div>
                  <div className="mt-1 text-xs text-brand-600">{p.duration}</div>
                  <ul className="mt-2 space-y-1 text-xs text-slate-600">{(p.activities || []).map((a, j) => <li key={j}>• {a}</li>)}</ul>
                </li>
              ))}
            </ol>
          </div>
        </>
      )}
    </div>
  );
}

function EstimateCard({ icon: Icon, label, value, basis }) {
  return (
    <div className="rounded-xl bg-white p-3.5 ring-1 ring-slate-200">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500"><Icon size={13} />{label}</div>
      <div className={cx('mt-1 text-base font-bold', value ? 'text-slate-900' : 'text-slate-400')}>{value || 'Not estimated'}</div>
      <div className="mt-1 text-[11px] leading-snug text-slate-400">{basis}</div>
      <div className="mt-1.5 inline-flex rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700">Estimate · not realized</div>
    </div>
  );
}

/* ───────────── Suggestions (stored) ───────────── */
export function SuggestionsPanel({ analysis }) {
  if (!analysis) return <EmptyState icon={Lightbulb} title="No suggestions stored" />;
  const s = analysis.result;
  return (
    <div className="space-y-5">
      <AIBadge provider={analysis.provider} model={analysis.model} fallbackReason={analysis.fallbackReason} />
      <div className="grid gap-3 md:grid-cols-3">
        {[['Problem statement', s.problemStatement], ['Solution', s.proposedSolution], ['Expected impact', s.expectedImpact]].map(([k, v]) => v && (
          <div key={k} className="rounded-xl bg-slate-50 p-3.5">
            <div className="text-xs font-semibold text-slate-500">{k}</div>
            <div className="mt-1 text-sm font-medium text-slate-800">{v.assessment}</div>
            <div className="mt-1 text-xs text-slate-500">{v.suggestion}</div>
          </div>
        ))}
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <div><SectionTitle>Reduce complexity</SectionTitle><BulletList items={s.complexityReduction} tone="brand" /></div>
        <div><SectionTitle>Success metrics</SectionTitle><BulletList items={s.successMetrics} tone="emerald" /></div>
        <div><SectionTitle>Required resources</SectionTitle><BulletList items={s.resources} /></div>
        <div><SectionTitle>Measurable business outcomes</SectionTitle><BulletList items={s.businessOutcomes} tone="emerald" /></div>
      </div>
      {s.mergeOpportunities?.length > 0 && <div><SectionTitle icon={GitMerge}>Merge opportunities</SectionTitle><BulletList items={s.mergeOpportunities} tone="amber" /></div>}
    </div>
  );
}

/* ───────────── Related ideas ───────────── */
export function RelatedIdeas({ related, idea, onChange, canDismiss }) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(null);
  const isOwner = String(idea.submittedBy?._id || idea.submittedBy) === String(user._id);
  if (!related?.length) return <EmptyState icon={Link2} title="No similar ideas detected" message="Similarity is a signal — reviewers can still compare ideas manually." />;
  const act = async (key, fn, msg) => {
    setBusy(key);
    try { await fn(); toast.success(msg); onChange?.(); } catch (e) { toast.error(errorText(e)); } finally { setBusy(null); }
  };
  const linked = new Set((idea.linkedIdeas || []).map((l) => String(l.idea?._id || l.idea)));
  return (
    <div className="space-y-3">
      <div className="flex items-start gap-2 rounded-xl bg-sky-50 px-3.5 py-2.5 text-xs text-sky-800 ring-1 ring-sky-100">
        <Info size={14} className="mt-0.5 shrink-0" /> Similarity scores are signals, not verdicts. Ideas are never merged or rejected automatically.
      </div>
      {related.map((r) => (
        <div key={r._id} className="rounded-2xl p-4 ring-1 ring-slate-200">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-slate-400">{r.other.ideaId}</span>
                <RelationBadge relationship={r.relationship} />
                <StatusBadge status={r.other.status} />
                {linked.has(String(r.other._id)) && <Badge className="bg-brand-50 text-brand-700"><Link2 size={11} /> Linked</Badge>}
              </div>
              <Link to={ideaLink(user.role, r.other._id)} className="mt-1 block font-semibold text-slate-800 hover:text-brand-700">{r.other.title}</Link>
              <div className="text-xs text-slate-400">{r.other.project?.name} · {r.other.submittedBy?.name} · {r.method === 'embedding' ? 'semantic embedding' : 'local concept similarity'}</div>
            </div>
            <div className="text-right">
              <div className="text-2xl font-bold text-slate-900">{Math.round(r.similarity * 100)}%</div>
              <div className="text-[11px] text-slate-400">similarity signal</div>
            </div>
          </div>
          {r.explanation && <p className="mt-3 text-sm text-slate-600">{r.explanation}</p>}
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {r.alreadyCovered?.length > 0 && <div><SectionTitle>Already covered</SectionTitle><BulletList items={r.alreadyCovered} /></div>}
            {r.additionalValue?.length > 0 && <div><SectionTitle>Additional value</SectionTitle><BulletList items={r.additionalValue} tone="emerald" /></div>}
          </div>
          {r.combinationSuggestion && <div className="mt-3 rounded-xl bg-glow-50 px-3.5 py-2.5 text-sm text-glow-800"><GitMerge size={14} className="mr-1.5 inline" />{r.combinationSuggestion}</div>}
          <div className="mt-3 flex flex-wrap gap-2">
            {isOwner && !linked.has(String(r.other._id)) && <button className="btn-secondary btn-sm" disabled={busy} onClick={() => act(`l${r._id}`, () => api.linkIdea(idea._id, r.other._id), `Linked to ${r.other.ideaId}`)}><Link2 size={13} /> Link</button>}
            {isOwner && <button className="btn-secondary btn-sm" disabled={busy} onClick={() => act(`m${r._id}`, () => api.proposeMerge(idea._id, r.other._id, 'Proposed from idea details'), 'Merge proposed to reviewers')}><GitMerge size={13} /> Propose merge</button>}
            {canDismiss && <button className="btn-ghost btn-sm" disabled={busy} onClick={() => act(`d${r._id}`, () => api.dismissRelation(idea._id, r.other._id), 'Marked as not related')}>Not related</button>}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ───────────── Discussion ───────────── */
export function CommentThread({ ideaId, comments, onPosted, revisionMode }) {
  const { user } = useAuth();
  const [body, setBody] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [busy, setBusy] = useState(false);
  const roots = comments.filter((c) => !c.parent);
  const children = (id) => comments.filter((c) => String(c.parent) === String(id));
  const post = async () => {
    if (body.trim().length < 2) return;
    setBusy(true);
    try {
      await api.addComment(ideaId, body.trim(), replyTo?._id, revisionMode ? 'revision_response' : user.role === 'employee' ? 'discussion' : 'review_note');
      setBody('');
      setReplyTo(null);
      toast.success('Comment posted');
      onPosted?.();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const One = ({ c, nested }) => (
    <div className={cx('flex gap-3', nested && 'ml-11 mt-3')}>
      <Avatar name={c.author?.name} size="sm" />
      <div className="min-w-0 flex-1">
        <div className={cx('rounded-2xl px-4 py-2.5', c.author?.role === 'employee' ? 'bg-slate-50' : 'bg-brand-50/60')}>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-slate-800">{c.author?.name}</span>
            <span className="capitalize text-slate-400">{c.author?.role}</span>
            {c.kind === 'revision_response' && <span className="chip bg-orange-50 text-orange-700">Revision response</span>}
            <span className="text-slate-400">· {timeAgo(c.createdAt)}</span>
          </div>
          <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{c.body}</p>
        </div>
        {!nested && <button className="mt-1 inline-flex items-center gap-1 px-2 text-xs font-semibold text-slate-400 hover:text-glow-700" onClick={() => setReplyTo(c)}><Reply size={12} /> Reply</button>}
        {children(c._id).map((r) => <One key={r._id} c={r} nested />)}
      </div>
    </div>
  );
  return (
    <div className="space-y-4">
      {roots.length === 0 && <EmptyState icon={MessageSquare} title="No discussion yet" message="Start the conversation — questions and answers are visible to the submitter and reviewers." />}
      {roots.map((c) => <One key={c._id} c={c} />)}
      <div className="rounded-2xl ring-1 ring-slate-200 focus-within:ring-2 focus-within:ring-brand-200">
        {replyTo && <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2 text-xs text-slate-500">Replying to {replyTo.author?.name}<button className="font-semibold text-brand-600" onClick={() => setReplyTo(null)}>Cancel</button></div>}
        <textarea className="w-full resize-none rounded-2xl border-0 px-4 py-3 text-sm focus:outline-none" rows={3} placeholder={revisionMode ? 'Respond to the revision request…' : 'Add a comment or question…'} value={body} onChange={(e) => setBody(e.target.value)} />
        <div className="flex justify-end px-3 pb-3"><button className="btn-primary btn-sm" onClick={post} disabled={busy || body.trim().length < 2}><Send size={13} /> {busy ? 'Posting…' : 'Post'}</button></div>
      </div>
    </div>
  );
}

/* ───────────── History / audit ───────────── */
export function StatusTimeline({ history }) {
  if (!history?.length) return <EmptyState title="No history yet" />;
  return (
    <ol className="relative space-y-4 border-l-2 border-slate-100 pl-5">
      {[...history].reverse().map((h) => (
        <li key={h._id} className="relative">
          <span className={cx('absolute -left-[27px] top-1 flex h-4 w-4 items-center justify-center rounded-full ring-4 ring-white', STATUS[h.to]?.dot || 'bg-slate-400')} />
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {h.from && h.from !== h.to ? (<><StatusBadge status={h.from} /><ArrowRight size={13} className="text-slate-300" /><StatusBadge status={h.to} /></>) : <StatusBadge status={h.to} />}
          </div>
          {h.note && <p className="mt-1 text-sm text-slate-600">{h.note}</p>}
          <div className="mt-0.5 text-xs text-slate-400">{h.changedByName} <span className="capitalize">({h.role})</span> · {fmtDateTime(h.createdAt)}</div>
        </li>
      ))}
    </ol>
  );
}

export function ReviewTrail({ reviews }) {
  if (!reviews?.length) return <EmptyState icon={CircleDot} title="No reviewer decisions yet" message="Every decision is recorded here with the reviewer, reasoning and status change." />;
  return (
    <div className="space-y-3">
      {[...reviews].reverse().map((r) => (
        <div key={r._id} className="rounded-2xl p-4 ring-1 ring-slate-200">
          <div className="flex flex-wrap items-center gap-2">
            <Avatar name={r.reviewerName} size="sm" />
            <span className="text-sm font-semibold text-slate-800">{r.reviewerName}</span>
            <span className="text-xs capitalize text-slate-400">{r.reviewerRole}</span>
            <span className="chip bg-slate-100 text-slate-700">{REVIEW_ACTION[r.action]?.label}</span>
            <span className="ml-auto text-xs text-slate-400">{fmtDateTime(r.createdAt)}</span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <StatusBadge status={r.previousStatus} /> <ArrowRight size={12} /> <StatusBadge status={r.newStatus} />
            {r.aiScoreAtDecision != null && <span>· AI score at decision: <b>{r.aiScoreAtDecision}</b> (advisory)</span>}
          </div>
          {r.comments && <p className="mt-2 text-sm text-slate-700">{r.comments}</p>}
          {r.revisionItems?.length > 0 && (
            <div className="mt-2 rounded-xl bg-orange-50 p-3">
              <div className="mb-1 text-xs font-semibold text-orange-800">What needs to improve</div>
              <BulletList items={r.revisionItems} tone="amber" />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/* ───────────── Implementation (read view) ───────────── */
export function ImplementationSummary({ implementation }) {
  if (!implementation) return <EmptyState icon={TrendingUp} title="Not in implementation" message="Approved ideas get an implementation plan with milestones and impact metrics." />;
  const imp = implementation.impact;
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-4">
        <Meta label="Status" value={<ImplBadge status={implementation.status} />} />
        <Meta label="Owner" value={implementation.owner?.name || 'Unassigned'} />
        <Meta label="Target date" value={fmtDate(implementation.targetDate)} />
        <Meta label="Schedule" value={<span className={cx('capitalize', imp?.scheduleStatus === 'delayed' ? 'text-rose-600' : imp?.scheduleStatus === 'at_risk' ? 'text-amber-600' : 'text-emerald-600')}>{imp?.scheduleStatus?.replace('_', ' ')}</span>} />
      </div>
      <div><SectionTitle>Progress</SectionTitle><ProgressBar value={implementation.progress} showLabel /></div>
      <div>
        <SectionTitle>Milestones</SectionTitle>
        {implementation.milestones?.length ? (
          <ul className="space-y-2">
            {implementation.milestones.map((m) => (
              <li key={m._id} className="flex items-center gap-3 rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm">
                {m.status === 'completed' ? <CheckCircle2 size={16} className="text-emerald-500" /> : m.status === 'delayed' ? <AlertTriangle size={16} className="text-rose-500" /> : <CircleDot size={16} className="text-slate-400" />}
                <span className="flex-1 font-medium text-slate-700">{m.title}</span>
                <span className={cx('chip', MILESTONE_STATUS[m.status]?.cls)}>{MILESTONE_STATUS[m.status]?.label}</span>
                <span className="w-24 text-right text-xs text-slate-400">{fmtDate(m.dueDate)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-slate-400">No milestones defined yet.</p>}
      </div>
      <MetricsTable metrics={implementation.metrics} />
    </div>
  );
}

export function MetricsTable({ metrics, actions }) {
  if (!metrics?.length) return <p className="text-sm text-slate-400">No impact metrics defined yet.</p>;
  return (
    <div>
      <SectionTitle>Planned vs. realized impact</SectionTitle>
      <div className="overflow-x-auto rounded-xl ring-1 ring-slate-200">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-400">
            <tr><th className="px-3 py-2">Metric</th><th className="px-3 py-2 text-right">Planned</th><th className="px-3 py-2 text-right">Actual</th><th className="px-3 py-2">Realization</th><th className="px-3 py-2">State</th>{actions && <th className="px-3 py-2" />}</tr>
          </thead>
          <tbody>
            {metrics.map((m) => {
              const pct = m.planned && m.actual != null ? Math.round((m.actual / m.planned) * 100) : null;
              const fmt = (v) => (v == null ? '—' : m.unit?.startsWith('USD') ? money(v) : `${num(v)} ${m.unit || ''}`);
              return (
                <tr key={m._id} className="border-t border-slate-100">
                  <td className="px-3 py-2.5"><div className="font-medium text-slate-800">{m.label}</div>{m.notes && <div className="text-xs text-slate-400">{m.notes}</div>}</td>
                  <td className="px-3 py-2.5 text-right text-slate-600">{fmt(m.planned)}</td>
                  <td className="px-3 py-2.5 text-right font-semibold text-slate-900">{fmt(m.actual)}</td>
                  <td className="w-40 px-3 py-2.5">{pct != null ? <ProgressBar value={Math.min(pct, 100)} tone={pct >= 100 ? 'emerald' : pct >= 70 ? 'brand' : 'amber'} showLabel /> : <span className="text-xs text-slate-400">—</span>}</td>
                  <td className="px-3 py-2.5">
                    {m.actual == null ? <span className="chip bg-slate-100 text-slate-500">Planned only</span> : m.verified ? <span className="chip bg-emerald-50 text-emerald-700"><CheckCircle2 size={11} /> Verified</span> : <span className="chip bg-amber-50 text-amber-700">Reported · unverified</span>}
                  </td>
                  {actions && <td className="px-3 py-2.5 text-right">{actions(m)}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[11px] text-slate-400">Only verified actual values count as realized impact. Planned values and AI estimates are never treated as achieved benefits.</p>
    </div>
  );
}
