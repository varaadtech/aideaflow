'use client';
import { routes } from '../../lib/routes';
import Link from 'next/link';
import { DollarSign, Clock, CheckCircle2, Rocket, TrendingUp, ShieldCheck, Download, Info } from 'lucide-react';
import { api } from '../../services/api';
import { useAsync } from '../../hooks/useAsync';
import { Card, CardHeader, ErrorState, ImplBadge, PageHeader, PageLoader, ProgressBar, StatCard } from '../../components/ui';
import { ChartCard, Bars, Donut, SERIES } from '../../components/charts';
import { IMPL_STATUS, money, num, downloadCSV } from '../../utils/format';

const PVR = [
  { key: 'plannedSavings', name: 'Planned (target)', color: SERIES[0] },
  { key: 'realizedSavings', name: 'Realized (verified)', color: SERIES[2] },
];
const IMPL_COLORS = { not_started: '#94a3b8', planning: SERIES[0], in_progress: SERIES[6], on_hold: SERIES[3], completed: SERIES[2], cancelled: SERIES[7] };
const kUSD = (v) => (v >= 1000 ? `$${Math.round(v / 1000)}k` : `$${v}`);

export default function ImpactDashboard() {
  const { data, loading, error, reload } = useAsync(() => api.impactInsights(), []);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const t = data.totals;
  const exportCsv = () => downloadCSV('impact-by-idea.csv', data.ideas.map((r) => ({ idea: r.ideaId, title: r.title, project: r.project, department: r.department, owner: r.owner, status: IMPL_STATUS[r.status]?.label, progress: r.progress, plannedSavingsUSD: r.plannedSavings, realizedVerifiedSavingsUSD: r.realizedSavings, reportedUnverifiedUSD: r.unverified, plannedHours: r.plannedHours, realizedVerifiedHours: r.realizedHours })));

  return (
    <>
      <PageHeader eyebrow="Admin portal" title="Impact dashboard" subtitle="Business value of implemented ideas — targets and measured results kept strictly apart" actions={<button className="btn-secondary" onClick={exportCsv}><Download size={16} /> Export CSV</button>} />
      <div className="mb-4 flex items-start gap-2 rounded-xl bg-sky-50 px-4 py-3 text-sm text-sky-800 ring-1 ring-sky-100">
        <Info size={16} className="mt-0.5 shrink-0" />
        <span><b>Realized</b> figures include only actual values an admin has verified. Planned targets, AI estimates and unverified reports are shown separately and never counted as achieved benefit.</span>
      </div>
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Implemented ideas" value={t.implemented} icon={CheckCircle2} tone="emerald" />
        <StatCard label="In flight" value={t.inFlight} icon={Rocket} tone="violet" hint={`${t.notStarted} approved, not started`} />
        <StatCard label="Success rate" value={t.successRate != null ? `${t.successRate}%` : '—'} icon={TrendingUp} tone="sky" hint="Completed ÷ (completed + cancelled)" />
        <StatCard label="Planned savings" value={money(t.plannedSavings)} icon={DollarSign} tone="slate" hint="Targets, not results" />
        <StatCard label="Realized savings" value={money(t.realizedSavings)} icon={ShieldCheck} tone="emerald" hint={`${t.realizationRate != null ? `${t.realizationRate}% of plan · ` : ''}${money(t.unverifiedSavings)} awaiting verification`} />
        <StatCard label="Hours saved / yr" value={num(t.realizedHours)} icon={Clock} tone="amber" hint={`Verified · ${num(t.plannedHours)} planned`} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard title="Savings by project" subtitle="Planned vs. verified realized (USD / year)" empty={!data.byProject.length}>
          <Bars data={data.byProject} xKey="name" series={PVR} valueFormatter={kUSD} />
        </ChartCard>
        <ChartCard title="Savings by department" subtitle="Planned vs. verified realized (USD / year)" empty={!data.byDepartment.length}>
          <Bars data={data.byDepartment} xKey="name" layout="vertical" series={PVR} valueFormatter={kUSD} />
        </ChartCard>
        <ChartCard title="Hours saved by project" subtitle="Planned vs. verified realized (hours / year)" empty={!data.byProject.some((p) => p.plannedHours || p.realizedHours)}>
          <Bars data={data.byProject} xKey="name" series={[{ key: 'plannedHours', name: 'Planned (target)', color: SERIES[0] }, { key: 'realizedHours', name: 'Realized (verified)', color: SERIES[2] }]} />
        </ChartCard>
        <ChartCard title="Implementation status" subtitle="All approved ideas">
          <Donut data={data.statusBreakdown.map((s) => ({ name: IMPL_STATUS[s.status].label, value: s.value, color: IMPL_COLORS[s.status] }))} totalLabel="Implementations" />
        </ChartCard>
      </div>
      <Card className="mt-6">
        <CardHeader title="Impact by idea" subtitle="Planned targets, verified results and unverified reports per implementation" />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead><tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-slate-400"><th className="px-5 py-3">Idea</th><th className="px-3 py-3">Status</th><th className="px-3 py-3">Progress</th><th className="px-3 py-3 text-right">Planned</th><th className="px-3 py-3 text-right">Realized (verified)</th><th className="px-3 py-3 text-right">Unverified</th><th className="px-3 py-3 text-right">Hours (plan / verified)</th></tr></thead>
            <tbody>
              {data.ideas.map((r) => (
                <tr key={r.ideaRef} className="border-b border-slate-50 hover:bg-slate-50">
                  <td className="px-5 py-3"><Link href={routes.implementation(r.ideaRef)} className="font-semibold text-slate-800 hover:text-glow-700"><span className="font-mono text-xs text-slate-400">{r.ideaId}</span> {r.title}</Link><div className="text-xs text-slate-400">{r.project} · {r.department} · owner {r.owner || '—'}</div></td>
                  <td className="px-3 py-3"><ImplBadge status={r.status} /></td>
                  <td className="w-32 px-3 py-3"><ProgressBar value={r.progress} showLabel tone={r.status === 'completed' ? 'emerald' : 'brand'} /></td>
                  <td className="px-3 py-3 text-right text-slate-500">{money(r.plannedSavings)}</td>
                  <td className="px-3 py-3 text-right font-semibold text-emerald-700">{money(r.realizedSavings)}</td>
                  <td className="px-3 py-3 text-right text-amber-700">{r.unverified ? money(r.unverified) : '—'}</td>
                  <td className="px-3 py-3 text-right text-slate-600">{num(r.plannedHours)} / {num(r.realizedHours)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
