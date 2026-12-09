'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { routes } from '../../lib/routes';
import { ArrowLeft, BarChart3, PlusCircle, ListChecks, Lightbulb, CheckCircle2, XCircle, Clock, PencilLine, Rocket, MessageSquare, Gauge, PieChart as PieIcon, TrendingUp } from 'lucide-react';
import { api } from '../../services/api';
import { useAsync } from '../../hooks/useAsync';
import { Card, CardHeader, ErrorState, PageLoader, Pills, ProgressBar, StatCard, Tabs, EmptyState, ImplBadge } from '../../components/ui';
import { ChartCard, Donut, Bars, Lines } from '../../components/charts';
import { IdeaTable } from '../../components/ideas';
import { STATUS } from '../../utils/format';
import CreateIdea from './CreateIdea';

export function EmployeeInsights({ projectId }) {
  const { data, loading, error, reload } = useAsync(() => api.employeeInsights(projectId), [projectId]);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const { counts, distribution, monthly, approvalTrend, implementationProgress, recentIdeas } = data;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        <StatCard label="Total ideas submitted" value={counts.total} icon={Lightbulb} />
        <StatCard label="Approved ideas" value={counts.approved} icon={CheckCircle2} tone="emerald" />
        <StatCard label="Rejected ideas" value={counts.rejected} icon={XCircle} tone="rose" />
        <StatCard label="Pending ideas" value={counts.pending} icon={Clock} tone="amber" hint="Submitted or under review" />
        <StatCard label="Requiring revision" value={counts.needsRevision} icon={PencilLine} tone="amber" />
        <StatCard label="Being implemented" value={counts.inImplementation} icon={Rocket} tone="violet" />
        <StatCard label="Successfully implemented" value={counts.implemented} icon={Rocket} tone="sky" />
        <StatCard label="Reviewer comments" value={counts.totalComments} icon={MessageSquare} tone="slate" />
        <StatCard label="Avg. AI evaluation score" value={counts.avgAiScore ?? '—'} icon={Gauge} hint="Advisory, out of 100" />
        <StatCard label="Parked ideas" value={counts.parked} icon={Clock} tone="slate" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard title="Idea status distribution" icon={PieIcon} empty={!distribution.length}>
          <Donut data={distribution.map((d) => ({ ...d, color: STATUS[d.status]?.color }))} totalLabel="ideas" />
        </ChartCard>
        <ChartCard title="Monthly idea submissions" subtitle="Last 8 months" icon={BarChart3} empty={!monthly.some((m) => m.submitted)}>
          <Bars data={monthly} series={[{ key: 'submitted', name: 'Submitted' }]} />
        </ChartCard>
        <ChartCard title="Idea approval trends" subtitle="Decisions per month and cumulative approval rate" icon={TrendingUp} empty={!approvalTrend.some((m) => m.approved || m.rejected)}>
          <Bars data={approvalTrend} series={[{ key: 'approved', name: 'Approved' }, { key: 'rejected', name: 'Rejected' }]} />
        </ChartCard>
        <ChartCard title="Implementation progress" subtitle="Your approved ideas in delivery" icon={Rocket} empty={!implementationProgress.length}>
          <div className="space-y-4 overflow-y-auto pr-1" style={{ maxHeight: 260 }}>
            {implementationProgress.map((p) => (
              <Link key={p.ideaId} href={routes.idea('employee', p.ideaRef)} className="block rounded-xl p-2 hover:bg-slate-50">
                <div className="mb-1.5 flex items-center justify-between gap-2 text-sm">
                  <span className="truncate font-medium text-slate-700"><span className="font-mono text-xs text-slate-400">{p.ideaId}</span> {p.title}</span>
                  <ImplBadge status={p.status} />
                </div>
                <ProgressBar value={p.progress} showLabel tone={p.status === 'completed' ? 'emerald' : 'brand'} />
              </Link>
            ))}
          </div>
        </ChartCard>
      </div>
      {approvalTrend.some((m) => m.approvalRate != null) && (
        <ChartCard title="Cumulative approval rate" subtitle="% of your decided ideas that were approved" icon={TrendingUp} height={200}>
          <Lines data={approvalTrend} series={[{ key: 'approvalRate', name: 'Approval rate %' }]} valueFormatter={(v) => `${v}%`} />
        </ChartCard>
      )}
      <Card>
        <CardHeader title="Recent ideas" subtitle="Click an idea for full details, AI analysis, reviewer comments and status history" icon={Lightbulb} />
        <IdeaTable ideas={recentIdeas} showProject={!projectId} emptyTitle="No ideas yet" emptyMessage="Use the New idea button to submit your first idea." />
      </Card>
    </div>
  );
}

function MyIdeas({ projectId }) {
  const [status, setStatus] = useState('all');
  const { data, loading, error, reload } = useAsync(() => api.ideas({ project: projectId }), [projectId]);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const all = data.ideas;
  const count = (s) => all.filter((i) => (s === 'pending' ? ['submitted', 'under_review'].includes(i.status) : i.status === s)).length;
  const shown = status === 'all' ? all : all.filter((i) => (status === 'pending' ? ['submitted', 'under_review'].includes(i.status) : i.status === status));
  const opts = [{ value: 'all', label: 'All', count: all.length }, ...['draft', 'pending', 'needs_revision', 'approved', 'in_implementation', 'implemented', 'rejected', 'parked'].map((s) => ({ value: s, label: s === 'pending' ? 'Pending review' : STATUS[s].label, count: count(s) })).filter((o) => o.count)];
  return (
    <Card>
      <div className="border-b border-slate-100 p-4"><Pills options={opts} value={status} onChange={setStatus} /></div>
      <IdeaTable ideas={shown} showProject={!projectId} emptyTitle="No ideas in this view" />
    </Card>
  );
}

export default function ProjectWorkspace() {
  const params = useSearchParams();
  const projectId = params.get('id');
  const router = useRouter();
  const tab = params.get('tab') || 'insights';
  const { data, loading, error, reload } = useAsync(() => api.project(projectId), [projectId]);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const p = data.project;
  const setTab = (t) => router.replace(routes.employeeProject(projectId, t === 'insights' ? {} : { tab: t }));
  return (
    <>
      <Link href="/employee" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800"><ArrowLeft size={15} /> All projects</Link>
      <div className="mb-6 flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-brand-600">{p.code} · Project workspace</div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{p.name}</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">{p.description}</p>
        </div>
        {tab !== 'create' && <button className="btn-primary" onClick={() => setTab('create')}><PlusCircle size={16} /> New idea</button>}
      </div>
      <Tabs
        className="mb-6"
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'insights', label: 'Insights', icon: BarChart3 },
          { value: 'ideas', label: 'My Ideas', icon: ListChecks },
        ]}
      />
      {tab === 'insights' && <EmployeeInsights projectId={projectId} />}
      {tab === 'create' && <CreateIdea project={p} editId={params.get('edit')} />}
      {tab === 'ideas' && <MyIdeas projectId={projectId} />}
      {!['insights', 'create', 'ideas'].includes(tab) && <EmptyState title="Unknown tab" />}
    </>
  );
}
