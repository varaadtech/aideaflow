'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQueryParam } from '../../lib/useQueryParam';
import { routes } from '../../lib/routes';
import toast from 'react-hot-toast';
import {
  ArrowLeft, CheckCircle2, XCircle, PencilLine, PauseCircle, Eye, Bot, Sparkles, HelpCircle, Scale, Plus, Trash2, Link2, MessageSquare, History, Rocket, Gauge, Users, GitMerge, ShieldCheck,
} from 'lucide-react';
import { api, errorText } from '../../services/api';
import { useAsync } from '../../hooks/useAsync';
import { useAuth } from '../../context/AuthContext';
import { AIBadge, Avatar, BulletList, Card, CardHeader, ErrorState, Modal, PageLoader, SectionTitle, StatusBadge, Tabs, cx, Badge } from '../../components/ui';
import { AIEvaluationPanel, CommentThread, IdeaBody, ImplementationSummary, RelatedIdeas, ReviewTrail, StatusTimeline, SuggestionsPanel } from '../../components/ideas';
import { fmtDate } from '../../utils/format';

const ACTIONS = [
  { key: 'move_to_under_review', label: 'Move to Under Review', icon: Eye, cls: 'btn-secondary', from: ['submitted', 'parked'] },
  { key: 'approve', label: 'Approve Idea', icon: CheckCircle2, cls: 'btn bg-emerald-600 text-white hover:bg-emerald-700', from: ['submitted', 'under_review', 'parked'] },
  { key: 'request_revision', label: 'Request Revision', icon: PencilLine, cls: 'btn bg-orange-500 text-white hover:bg-orange-600', from: ['submitted', 'under_review', 'parked'] },
  { key: 'park', label: 'Park Idea', icon: PauseCircle, cls: 'btn-secondary', from: ['submitted', 'under_review'] },
  { key: 'reject', label: 'Reject Idea', icon: XCircle, cls: 'btn bg-rose-600 text-white hover:bg-rose-700', from: ['submitted', 'under_review', 'parked'] },
];

function DecisionModal({ action, idea, onClose, onDone }) {
  const [comments, setComments] = useState('');
  const [items, setItems] = useState(['']);
  const [busy, setBusy] = useState(false);
  if (!action) return null;
  const isRevision = action.key === 'request_revision';
  const needsComment = action.key !== 'move_to_under_review';
  const submit = async () => {
    setBusy(true);
    try {
      await api.review(idea._id, action.key, comments, isRevision ? items.filter((s) => s.trim()) : []);
      toast.success(`${idea.ideaId}: ${action.label.replace(' Idea', '')} recorded`);
      onDone();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const canSubmit = !needsComment || comments.trim().length >= 5;
  return (
    <Modal
      open
      onClose={onClose}
      title={`${action.label} · ${idea.ideaId}`}
      subtitle="Your decision, reasoning and the status change are stored permanently in the audit trail."
      footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className={action.cls} onClick={submit} disabled={busy || !canSubmit}>{busy ? 'Saving…' : `Confirm: ${action.label}`}</button></>}
    >
      <div className="space-y-4">
        {idea.aiScore != null && (
          <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-500"><ShieldCheck size={14} /> The AI score ({idea.aiScore}/100) is advisory and does not decide the outcome. Your judgement does.</div>
        )}
        <label className="block">
          <span className="label">{needsComment ? 'Comments & reasoning (required)' : 'Comment (optional)'}</span>
          <textarea className="input min-h-[120px]" value={comments} onChange={(e) => setComments(e.target.value)} placeholder={isRevision ? 'Summarise what is missing…' : action.key === 'reject' ? 'Explain why, and what would make it viable…' : 'Share your reasoning…'} />
        </label>
        {isRevision && (
          <div>
            <span className="label">What the employee needs to improve</span>
            <div className="space-y-2">
              {items.map((it, i) => (
                <div key={i} className="flex gap-2">
                  <input className="input" value={it} onChange={(e) => setItems(items.map((x, j) => (j === i ? e.target.value : x)))} placeholder={`Improvement ${i + 1}, e.g. "Quantify the expected hours saved"`} />
                  {items.length > 1 && <button className="btn-ghost btn-sm" onClick={() => setItems(items.filter((_, j) => j !== i))}><Trash2 size={14} /></button>}
                </div>
              ))}
              <button className="btn-ghost btn-sm" onClick={() => setItems([...items, ''])}><Plus size={14} /> Add item</button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

function ReviewAssistant({ idea, initial }) {
  const [data, setData] = useState(initial);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try { const r = await api.reviewAssist(idea._id, draft || undefined); setData(r.reviewAssist); } catch (e) { toast.error(errorText(e)); } finally { setBusy(false); }
  };
  const r = data?.result;
  const align = { aligned: ['Aligned with AI', 'bg-emerald-50 text-emerald-700'], reviewer_more_positive: ['Reviewers more positive than AI', 'bg-sky-50 text-sky-700'], reviewer_more_critical: ['Reviewers more critical than AI', 'bg-amber-50 text-amber-700'], no_reviewer_input: ['No reviewer input yet', 'bg-slate-100 text-slate-600'] };
  return (
    <Card>
      <CardHeader title="AI Review Assistant" subtitle="Summary, gaps and questions to ask — never a decision" icon={Bot} action={data && <AIBadge provider={data.provider} model={data.model} fallbackReason={data.fallbackReason} />} />
      <div className="space-y-4 p-5">
        <textarea className="input min-h-[60px] text-sm" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Optional: paste your draft comments to compare them with the AI findings…" />
        <button className="btn-primary btn-sm w-full" onClick={run} disabled={busy}><Sparkles size={14} /> {busy ? 'Analysing…' : r ? 'Refresh assistant' : 'Run review assistant'}</button>
        {r && (
          <div className="space-y-4 animate-fade-in">
            <p className="text-sm leading-relaxed text-slate-700">{r.summary}</p>
            <div><SectionTitle icon={CheckCircle2}>Strengths</SectionTitle><BulletList items={r.strengths} tone="emerald" /></div>
            <div><SectionTitle icon={XCircle}>Weaknesses</SectionTitle><BulletList items={r.weaknesses} tone="rose" /></div>
            <div><SectionTitle icon={HelpCircle}>Unanswered questions</SectionTitle><BulletList items={r.unansweredQuestions} tone="amber" /></div>
            <div><SectionTitle icon={MessageSquare}>Questions to ask the employee</SectionTitle><BulletList items={r.questionsForEmployee} tone="brand" /></div>
            <div>
              <SectionTitle icon={Scale}>Reviewer comments vs. AI findings</SectionTitle>
              <span className={cx('chip', align[r.reviewerVsAI?.alignment]?.[1])}>{align[r.reviewerVsAI?.alignment]?.[0]}</span>
              <div className="mt-2"><BulletList items={r.reviewerVsAI?.notes} empty="Add comments to compare." /></div>
            </div>
            <p className="text-[11px] text-slate-400">{r.disclaimer}</p>
          </div>
        )}
      </div>
    </Card>
  );
}

export default function ReviewWorkspace({ admin }) {
  const id = useQueryParam('id');
  const router = useRouter();
  const { user } = useAuth();
  const [action, setAction] = useState(null);
  const [tab, setTab] = useState('evaluation');
  const [busy, setBusy] = useState(false);
  const { data, loading, error, reload } = useAsync(() => api.idea(id), [id]);
  if (loading && !data) return <PageLoader label="Opening review workspace…" />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const { idea, evaluation, suggestions, reviewAssist, related, reviews, comments, history, implementation } = data;
  const ownIdea = String(idea.submittedBy?._id) === String(user._id);
  const available = ACTIONS.filter((a) => a.from.includes(idea.status));
  const proposals = (idea.mergeProposals || []).filter((p) => p.status === 'proposed');

  const rerun = async () => {
    setBusy(true);
    try { await api.reevaluate(idea._id); toast.success('AI evaluation refreshed'); reload(true); } catch (e) { toast.error(errorText(e)); } finally { setBusy(false); }
  };
  const decideMerge = async (p, status) => {
    try { await api.decideMerge(idea._id, p._id, status); toast.success(`Merge proposal ${status}`); reload(true); } catch (e) { toast.error(errorText(e)); }
  };

  return (
    <>
      <button onClick={() => router.back()} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800"><ArrowLeft size={15} /> Back</button>

      <Card className="mb-6 p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-mono text-slate-400">{idea.ideaId}</span>
              <StatusBadge status={idea.status} />
              {admin && <Badge className="bg-brand-50 text-brand-700">Admin view · decisions are audited</Badge>}
            </div>
            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">{idea.title}</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            {ownIdea ? <span className="text-sm text-slate-500">You submitted this idea, so you cannot review it.</span>
              : available.length ? available.map((a) => <button key={a.key} className={cx(a.cls, 'btn-sm py-2')} onClick={() => setAction(a)}><a.icon size={15} /> {a.label}</button>)
              : <span className="text-sm text-slate-500">No review actions available in status “{idea.status.replace('_', ' ')}”.</span>}
            {admin && ['approved', 'in_implementation', 'implemented'].includes(idea.status) && <Link href={routes.implementation(idea._id)} className="btn-primary btn-sm py-2"><Rocket size={15} /> Implementation</Link>}
          </div>
        </div>
      </Card>

      {proposals.length > 0 && (
        <Card className="mb-6 p-4">
          <SectionTitle icon={GitMerge}>Pending merge proposals</SectionTitle>
          {proposals.map((p) => (
            <div key={p._id} className="flex flex-wrap items-center gap-3 border-t border-slate-100 py-2 text-sm first:border-0">
              <span>{p.proposedBy?.name} proposed merging with <b>{p.idea?.ideaId}</b> “{p.idea?.title}”</span>
              <span className="ml-auto flex gap-2"><button className="btn-secondary btn-sm" onClick={() => decideMerge(p, 'accepted')}>Accept</button><button className="btn-ghost btn-sm" onClick={() => decideMerge(p, 'declined')}>Decline</button></span>
            </div>
          ))}
        </Card>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        {/* LEFT: idea */}
        <div className="space-y-6">
          <Card className="p-5">
            <div className="mb-5 grid gap-3 sm:grid-cols-2">
              <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
                <Avatar name={idea.submittedBy?.name} />
                <div className="min-w-0"><div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Submitted by</div><div className="truncate text-sm font-semibold text-slate-800">{idea.submittedBy?.name}</div><div className="truncate text-xs text-slate-500">{idea.submittedBy?.title}</div></div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 text-sm">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Department · Project</div>
                <div className="font-semibold text-slate-800">{idea.department}</div>
                <div className="text-xs text-slate-500">{idea.project?.name} · submitted {fmtDate(idea.submittedAt)}</div>
              </div>
            </div>
            <IdeaBody idea={idea} />
          </Card>
          <Card>
            <CardHeader title="Related ideas" subtitle="Detected by semantic similarity" icon={Link2} />
            <div className="p-5"><RelatedIdeas related={related} idea={idea} onChange={() => reload(true)} canDismiss /></div>
          </Card>
        </div>

        {/* RIGHT: AI + collaboration */}
        <div className="space-y-6">
          <Card>
            <div className="px-5 pt-4">
              <Tabs
                value={tab}
                onChange={setTab}
                tabs={[
                  { value: 'evaluation', label: 'AI Evaluation', icon: Gauge },
                  { value: 'suggestions', label: 'AI Recommendations', icon: Sparkles },
                  { value: 'discussion', label: 'Discussion', icon: MessageSquare, count: comments.length },
                  { value: 'trail', label: 'Audit Trail', icon: Users, count: reviews.length },
                  { value: 'history', label: 'History', icon: History },
                  ...(implementation ? [{ value: 'impl', label: 'Implementation', icon: Rocket }] : []),
                ]}
              />
            </div>
            <div className="p-5">
              {tab === 'evaluation' && <AIEvaluationPanel analysis={evaluation} onReevaluate={rerun} busy={busy} />}
              {tab === 'suggestions' && <SuggestionsPanel analysis={suggestions} />}
              {tab === 'discussion' && <CommentThread ideaId={idea._id} comments={comments} onPosted={() => reload(true)} />}
              {tab === 'trail' && <ReviewTrail reviews={reviews} />}
              {tab === 'history' && <StatusTimeline history={history} />}
              {tab === 'impl' && <ImplementationSummary implementation={implementation} />}
            </div>
          </Card>
          <ReviewAssistant idea={idea} initial={reviewAssist} />
        </div>
      </div>

      {action && <DecisionModal action={action} idea={idea} onClose={() => setAction(null)} onDone={() => { setAction(null); reload(true); }} />}
    </>
  );
}
