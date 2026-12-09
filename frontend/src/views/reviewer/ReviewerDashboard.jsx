'use client';
import { routes } from '../../lib/routes';
import Link from 'next/link';
import { ClipboardList, Clock, CheckCircle2, XCircle, PencilLine, PauseCircle, Timer, Inbox, ArrowRight, FolderKanban } from 'lucide-react';
import { api } from '../../services/api';
import { useAsync } from '../../hooks/useAsync';
import { useAuth } from '../../context/AuthContext';
import { Card, CardHeader, EmptyState, ErrorState, PageHeader, PageLoader, StatCard, StatusBadge, ScoreRing } from '../../components/ui';
import { ProjectCard } from '../../components/projects';
import { turnaround, timeAgo } from '../../utils/format';

export function ReviewerProjectGrid({ projects }) {
  if (!projects.length) return <Card><EmptyState icon={FolderKanban} title="No projects assigned" message="An administrator assigns reviewers to projects." /></Card>;
  return (
    <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
      {projects.map((p) => (
        <ProjectCard
          key={p._id}
          project={p}
          to={routes.reviewerProject(p._id)}
          stats={[['Total ideas', p.stats.total], ['Pending', p.stats.pending, 'text-amber-600'], ['Approved', p.stats.approved, 'text-emerald-600'], ['Rejected', p.stats.rejected, 'text-rose-600'], ['Revisions', p.stats.needsRevision, 'text-orange-600'], ['Parked', p.stats.parked, 'text-slate-600']]}
          footer={
            <div className={`flex items-center justify-between rounded-xl px-3 py-2 text-sm font-semibold ${p.stats.awaitingAction ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-700'}`}>
              <span className="flex items-center gap-2"><Inbox size={15} /> {p.stats.awaitingAction ? `${p.stats.awaitingAction} awaiting your action` : 'Nothing new to pick up'}</span>
              <ArrowRight size={15} />
            </div>
          }
        />
      ))}
    </div>
  );
}

export default function ReviewerDashboard() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useAsync(async () => {
    const [projects, insights, queue] = await Promise.all([api.projects(), api.reviewerInsights(), api.ideas({ status: 'pending', sort: 'oldest' })]);
    return { projects: projects.projects, insights, queue: queue.ideas };
  }, []);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const c = data.insights.counts;
  return (
    <>
      <PageHeader eyebrow="Reviewer portal" title={`Welcome back, ${user.name.split(' ')[0]}`} subtitle={`${c.pending} idea${c.pending === 1 ? '' : 's'} waiting for review across ${data.projects.length} project${data.projects.length === 1 ? '' : 's'}`} actions={<Link href="/reviewer/queue" className="btn-primary"><ClipboardList size={16} /> Open review queue</Link>} />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4 xl:grid-cols-7">
        <StatCard label="Assigned ideas" value={c.totalAssigned} icon={ClipboardList} />
        <StatCard label="Pending reviews" value={c.pending} icon={Clock} tone="amber" to="/reviewer/queue" />
        <StatCard label="Completed reviews" value={c.completedReviews} icon={CheckCircle2} tone="emerald" to="/reviewer/history" />
        <StatCard label="Approved" value={c.approved} icon={CheckCircle2} tone="sky" />
        <StatCard label="Rejected" value={c.rejected} icon={XCircle} tone="rose" />
        <StatCard label="Revision requests" value={c.revisions} icon={PencilLine} tone="amber" />
        <StatCard label="Avg. turnaround" value={turnaround(c.avgTurnaroundHours)} icon={Timer} tone="violet" />
      </div>

      <div className="mb-4 mt-10"><h2 className="text-lg font-bold text-slate-900">Assigned projects</h2><p className="text-sm text-slate-500">You can only see ideas in projects assigned to you.</p></div>
      <ReviewerProjectGrid projects={data.projects} />

      <Card className="mt-10">
        <CardHeader title="Oldest ideas awaiting review" subtitle="Submitted and under-review ideas, oldest first" icon={Clock} action={<Link href="/reviewer/queue" className="text-sm font-semibold text-brand-600 hover:underline">View all</Link>} />
        {data.queue.length === 0 ? <EmptyState icon={CheckCircle2} title="Queue is clear" message="Great work — no ideas are waiting for review." /> : (
          <ul className="divide-y divide-slate-50">
            {data.queue.slice(0, 6).map((i) => (
              <li key={i._id}>
                <Link href={routes.idea('reviewer', i._id)} className="flex items-center gap-4 px-5 py-3 transition hover:bg-slate-50">
                  <ScoreRing score={i.aiScore} size={40} stroke={4} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-slate-800"><span className="font-mono text-xs text-slate-400">{i.ideaId}</span> {i.title}</div>
                    <div className="text-xs text-slate-500">{i.submittedBy?.name} · {i.project?.name} · submitted {timeAgo(i.submittedAt)}</div>
                  </div>
                  <StatusBadge status={i.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
