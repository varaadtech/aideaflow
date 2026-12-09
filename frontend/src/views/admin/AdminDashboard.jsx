'use client';
import Link from 'next/link';
import { Users, UserCheck, Building2, Lightbulb, CheckCircle2, XCircle, Clock, Rocket, Trophy, Coins, BadgeCheck, PieChart, BarChart3, TrendingUp, Activity, Layers } from 'lucide-react';
import { api } from '../../services/api';
import { useAsync } from '../../hooks/useAsync';
import { ErrorState, PageHeader, PageLoader, StatCard } from '../../components/ui';
import { ChartCard, Donut, Bars, Lines } from '../../components/charts';
import { STATUS, money } from '../../utils/format';

export default function AdminDashboard() {
  const { data, loading, error, reload } = useAsync(() => api.orgInsights(), []);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const k = data.kpis;
  return (
    <>
      <PageHeader eyebrow="Admin portal" title="Organization overview" subtitle="Innovation pipeline health across every project and department" actions={<><Link href="/admin/ideas" className="btn-secondary">All ideas</Link><Link href="/admin/impact" className="btn-primary"><TrendingUp size={16} /> Impact dashboard</Link></>} />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4 xl:grid-cols-6">
        <StatCard label="Employees" value={k.employees} icon={Users} to="/admin/users" />
        <StatCard label="Reviewers" value={k.reviewers} icon={UserCheck} tone="violet" to="/admin/users" />
        <StatCard label="Active projects" value={k.projects} icon={Building2} tone="sky" to="/admin/projects" />
        <StatCard label="Submitted ideas" value={k.total} icon={Lightbulb} to="/admin/ideas" />
        <StatCard label="Approved ideas" value={k.approved} icon={CheckCircle2} tone="emerald" hint="Incl. in implementation & implemented" />
        <StatCard label="Rejected ideas" value={k.rejected} icon={XCircle} tone="rose" />
        <StatCard label="Pending ideas" value={k.pending} icon={Clock} tone="amber" />
        <StatCard label="Under implementation" value={k.inImplementation} icon={Rocket} tone="violet" to="/admin/implementation" />
        <StatCard label="Implemented" value={k.implemented} icon={Trophy} tone="sky" />
        <StatCard label="Needs revision / parked" value={`${k.needsRevision} / ${k.parked}`} icon={Layers} tone="slate" />
        <StatCard label="Estimated savings" value={money(k.estimatedSavings)} icon={Coins} tone="amber" hint="Planned targets · not realized" />
        <StatCard label="Realized savings" value={money(k.realizedSavings)} icon={BadgeCheck} tone="emerald" hint="Verified actuals only" />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <ChartCard title="Organization-wide idea status" icon={PieChart}>
          <Donut data={data.distribution.map((d) => ({ ...d, color: STATUS[d.status]?.color }))} totalLabel="ideas" />
        </ChartCard>
        <ChartCard title="Department-wise idea submissions" icon={BarChart3}>
          <Bars data={data.departments} xKey="name" layout="vertical" series={[{ key: 'value', name: 'Ideas' }]} />
        </ChartCard>
        <ChartCard title="Project-wise innovation performance" icon={Building2}>
          <Bars data={data.projectPerformance} xKey="project" series={[{ key: 'submitted', name: 'Submitted' }, { key: 'approved', name: 'Approved' }, { key: 'implemented', name: 'Implemented' }]} />
        </ChartCard>
        <ChartCard title="Monthly submission trends" subtitle="Submitted vs. decided (approved or rejected)" icon={Activity}>
          <Lines data={data.monthly} series={[{ key: 'submitted', name: 'Submitted' }, { key: 'decided', name: 'Decided' }]} />
        </ChartCard>
        <ChartCard title="Implementation completion trends" icon={Rocket}>
          <Bars data={data.implementationTrend} series={[{ key: 'started', name: 'Plans created' }, { key: 'completed', name: 'Completed' }]} />
        </ChartCard>
        <ChartCard title="Planned vs. realized business impact" subtitle="Cumulative cost savings (USD/yr) — realized counts verified actuals only" icon={TrendingUp}>
          <Lines data={data.plannedVsRealized} series={[{ key: 'planned', name: 'Planned (target)', dashed: true }, { key: 'realized', name: 'Realized (verified)' }]} valueFormatter={(v) => `$${Math.round(v / 1000)}k`} />
        </ChartCard>
      </div>
    </>
  );
}
