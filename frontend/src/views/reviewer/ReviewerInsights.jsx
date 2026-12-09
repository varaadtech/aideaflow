'use client';
import { routes } from '../../lib/routes';
import Link from 'next/link';
import { ClipboardList, Clock, CheckCircle2, XCircle, PencilLine, PauseCircle, Timer, BarChart3, PieChart, Activity, FolderKanban } from 'lucide-react';
import { api } from '../../services/api';
import { useAsync } from '../../hooks/useAsync';
import { Card, CardHeader, EmptyState, ErrorState, PageHeader, PageLoader, StatCard, StatusBadge } from '../../components/ui';
import { ChartCard, Donut, Bars } from '../../components/charts';
import { REVIEW_ACTION, turnaround, timeAgo } from '../../utils/format';

export default function ReviewerInsights() {
  const { data, loading, error, reload } = useAsync(() => api.reviewerInsights(), []);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const c = data.counts;
  return (
    <>
      <PageHeader eyebrow="Reviewer portal" title="Reviewer insights" subtitle="Your review workload and decision patterns" />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard label="Total assigned ideas" value={c.totalAssigned} icon={ClipboardList} />
        <StatCard label="Pending reviews" value={c.pending} icon={Clock} tone="amber" />
        <StatCard label="Completed reviews" value={c.completedReviews} icon={CheckCircle2} tone="emerald" />
        <StatCard label="Avg. turnaround" value={turnaround(c.avgTurnaroundHours)} icon={Timer} tone="violet" hint="Submission → your decision" />
        <StatCard label="Approved" value={c.approved} icon={CheckCircle2} tone="sky" />
        <StatCard label="Rejected" value={c.rejected} icon={XCircle} tone="rose" />
        <StatCard label="Revision requests" value={c.revisions} icon={PencilLine} tone="amber" />
        <StatCard label="Parked" value={c.parked} icon={PauseCircle} tone="slate" />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <ChartCard title="Project-wise review distribution" icon={FolderKanban} empty={!data.projectDistribution.some((p) => p.total)}>
          <Bars data={data.projectDistribution} xKey="project" layout="vertical" stacked series={[{ key: 'pending', name: 'Pending' }, { key: 'approved', name: 'Approved' }, { key: 'needsRevision', name: 'Revision' }, { key: 'rejected', name: 'Rejected' }]} />
        </ChartCard>
        <ChartCard title="Approval / rejection ratio" subtitle="Your decisions" icon={PieChart} empty={!c.completedReviews}>
          <Donut data={data.ratio} totalLabel="decisions" />
        </ChartCard>
      </div>
      <div className="mt-6">
        <ChartCard title="Monthly review trends" subtitle="Your decisions per month" icon={BarChart3} empty={!data.monthly.some((m) => m.approved + m.rejected + m.revisions + m.parked)}>
          <Bars data={data.monthly} stacked series={[{ key: 'approved', name: 'Approved' }, { key: 'rejected', name: 'Rejected' }, { key: 'revisions', name: 'Revision requested' }, { key: 'parked', name: 'Parked' }]} />
        </ChartCard>
      </div>
      <Card className="mt-6">
        <CardHeader title="Recent reviewer activity" icon={Activity} />
        {data.recentActivity.length === 0 ? <EmptyState title="No activity yet" /> : (
          <ul className="divide-y divide-slate-50">
            {data.recentActivity.map((a) => (
              <li key={a._id}><Link href={routes.idea('reviewer', a.ideaRef)} className="flex items-center gap-4 px-5 py-3 hover:bg-slate-50">
                <StatusBadge status={a.newStatus} />
                <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium text-slate-800">{REVIEW_ACTION[a.action]?.label} · <span className="font-mono text-xs text-slate-400">{a.ideaId}</span> {a.title}</div>{a.comments && <div className="truncate text-xs text-slate-500">{a.comments}</div>}</div>
                <span className="text-xs text-slate-400">{timeAgo(a.at)}</span>
              </Link></li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
