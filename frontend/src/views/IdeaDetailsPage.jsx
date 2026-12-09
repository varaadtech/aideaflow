'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQueryParam } from '../lib/useQueryParam';
import { routes } from '../lib/routes';
import toast from 'react-hot-toast';
import { ArrowLeft, FileText, Gauge, Link2, MessageSquare, History, Rocket, Lightbulb, PencilLine, AlertCircle, Trash2 } from 'lucide-react';
import { api, errorText } from '../services/api';
import { useAsync } from '../hooks/useAsync';
import { Card, ErrorState, PageLoader, StatusBadge, Tabs, BulletList, cx } from '../components/ui';
import { AIEvaluationPanel, CommentThread, IdeaBody, ImplementationSummary, RelatedIdeas, ReviewTrail, StatusTimeline, SuggestionsPanel } from '../components/ideas';
import { fmtDate } from '../utils/format';

/** Employee view of an idea: full details, AI analysis, reviewer feedback, discussion, history. */
export default function IdeaDetailsPage() {
  const id = useQueryParam('id');
  const router = useRouter();
  const [tab, setTab] = useState('overview');
  const [busy, setBusy] = useState(false);
  const { data, loading, error, reload } = useAsync(() => api.idea(id), [id]);
  if (loading && !data) return <PageLoader label="Loading idea…" />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const { idea, evaluation, suggestions, related, reviews, comments, history, implementation } = data;
  const lastRevision = [...reviews].reverse().find((r) => r.action === 'request_revision');
  const editable = ['draft', 'needs_revision'].includes(idea.status);

  const rerun = async () => {
    setBusy(true);
    try { await api.reevaluate(idea._id); toast.success('AI analysis refreshed'); reload(true); } catch (e) { toast.error(errorText(e)); } finally { setBusy(false); }
  };
  const removeDraft = async () => {
    if (!window.confirm('Delete this draft? This cannot be undone.')) return;
    try { await api.deleteIdea(idea._id); toast.success('Draft deleted'); router.push('/employee/ideas'); } catch (e) { toast.error(errorText(e)); }
  };

  const tabs = [
    { value: 'overview', label: 'Overview', icon: FileText },
    { value: 'ai', label: 'AI Evaluation', icon: Gauge },
    { value: 'suggestions', label: 'AI Suggestions', icon: Lightbulb },
    { value: 'related', label: 'Similar Ideas', icon: Link2, count: related.length },
    { value: 'discussion', label: 'Discussion & Reviews', icon: MessageSquare, count: comments.length + reviews.length },
    { value: 'history', label: 'Status History', icon: History },
    ...(implementation ? [{ value: 'implementation', label: 'Implementation', icon: Rocket }] : []),
  ];

  return (
    <>
      <button onClick={() => router.back()} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800"><ArrowLeft size={15} /> Back</button>
      <Card className="mb-6 overflow-hidden">
        <div className="h-1.5 bg-gradient-to-r from-brand-600 via-glow-500 to-glow-300" />
        <div className="flex flex-col gap-4 p-6 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-mono text-slate-400">{idea.ideaId}</span>
              <StatusBadge status={idea.status} />
              <span className="text-slate-400">· {idea.project?.name} · {idea.department}</span>
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">{idea.title}</h1>
            <div className="mt-1 text-sm text-slate-500">Submitted {fmtDate(idea.submittedAt)} · last updated {fmtDate(idea.updatedAt)}{idea.revisionCount ? ` · ${idea.revisionCount} revision(s)` : ''}</div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {editable && (
              <Link href={routes.employeeProject(idea.project._id, { tab: 'create', edit: idea._id })} className="btn-primary">
                <PencilLine size={16} /> {idea.status === 'draft' ? 'Continue editing' : 'Revise & resubmit'}
              </Link>
            )}
            {idea.status === 'draft' && <button className="btn-secondary" onClick={removeDraft}><Trash2 size={15} /> Delete draft</button>}
          </div>
        </div>
        {idea.status === 'needs_revision' && lastRevision && (
          <div className="mx-6 mb-6 rounded-2xl bg-orange-50 p-4 ring-1 ring-orange-100">
            <div className="flex items-center gap-2 font-semibold text-orange-800"><AlertCircle size={16} /> {lastRevision.reviewerName} requested a revision</div>
            {lastRevision.comments && <p className="mt-1 text-sm text-orange-900/80">{lastRevision.comments}</p>}
            <div className="mt-2"><BulletList items={lastRevision.revisionItems} tone="amber" /></div>
          </div>
        )}
      </Card>

      <Tabs tabs={tabs} value={tab} onChange={setTab} className="mb-6" />

      <div className={cx('grid gap-6', tab === 'overview' && 'lg:grid-cols-[1fr_340px]')}>
        <Card className="p-6">
          {tab === 'overview' && <IdeaBody idea={idea} />}
          {tab === 'ai' && <AIEvaluationPanel analysis={evaluation} onReevaluate={idea.status !== 'draft' ? rerun : null} busy={busy} />}
          {tab === 'suggestions' && <SuggestionsPanel analysis={suggestions} />}
          {tab === 'related' && <RelatedIdeas related={related} idea={idea} onChange={() => reload(true)} />}
          {tab === 'discussion' && (
            <div className="grid gap-8 xl:grid-cols-2">
              <div><h3 className="mb-3 font-semibold text-slate-900">Reviewer decisions</h3><ReviewTrail reviews={reviews} /></div>
              <div><h3 className="mb-3 font-semibold text-slate-900">Discussion</h3><CommentThread ideaId={idea._id} comments={comments} onPosted={() => reload(true)} revisionMode={idea.status === 'needs_revision'} /></div>
            </div>
          )}
          {tab === 'history' && <StatusTimeline history={history} />}
          {tab === 'implementation' && <ImplementationSummary implementation={implementation} />}
        </Card>
        {tab === 'overview' && (
          <div className="space-y-6">
            <Card className="p-5">
              <AIEvaluationPanel analysis={evaluation} compact />
              <button className="btn-secondary btn-sm mt-4 w-full" onClick={() => setTab('ai')}>View full AI analysis</button>
            </Card>
            {related.length > 0 && (
              <Card className="p-5">
                <div className="mb-2 text-sm font-semibold text-slate-900">Similar ideas</div>
                {related.slice(0, 3).map((r) => (
                  <button key={r._id} onClick={() => setTab('related')} className="flex w-full items-center justify-between gap-2 border-b border-slate-50 py-2 text-left text-sm last:border-0">
                    <span className="truncate text-slate-700"><span className="font-mono text-xs text-slate-400">{r.other.ideaId}</span> {r.other.title}</span>
                    <span className="font-semibold text-slate-900">{Math.round(r.similarity * 100)}%</span>
                  </button>
                ))}
              </Card>
            )}
          </div>
        )}
      </div>
    </>
  );
}
