'use client';
import { routes } from '../../lib/routes';
import { useState } from 'react';
import Link from 'next/link';
import { Rocket, AlertTriangle, CheckCircle2, Clock, Search, Download } from 'lucide-react';
import { api } from '../../services/api';
import { useAsync } from '../../hooks/useAsync';
import { Card, EmptyState, ErrorState, ImplBadge, PageHeader, PageLoader, Pills, ProgressBar, StatCard, Badge } from '../../components/ui';
import { IMPL_STATUS, fmtDate, money, downloadCSV } from '../../utils/format';

const SCHEDULE = {
  on_track: { label: 'On track', cls: 'bg-emerald-50 text-emerald-700' },
  at_risk: { label: 'At risk', cls: 'bg-amber-50 text-amber-700' },
  delayed: { label: 'Delayed', cls: 'bg-rose-50 text-rose-700' },
  completed: { label: 'Completed', cls: 'bg-indigo-50 text-indigo-700' },
  not_scheduled: { label: 'No schedule', cls: 'bg-slate-100 text-slate-500' },
};
export const ScheduleBadge = ({ status }) => { const s = SCHEDULE[status] || SCHEDULE.not_scheduled; return <Badge className={s.cls}>{s.label}</Badge>; };

export default function ImplementationTracking() {
  const [status, setStatus] = useState('all');
  const [q, setQ] = useState('');
  const { data, loading, error, reload } = useAsync(() => api.implementations(), []);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const rows = data.implementations;
  const shown = rows.filter((r) => (status === 'all' || r.status === status) && (!q || `${r.idea.ideaId} ${r.idea.title} ${r.owner?.name || ''} ${r.idea.project?.name || ''}`.toLowerCase().includes(q.toLowerCase())));
  const count = (s) => rows.filter((r) => r.status === s).length;
  const exportCsv = () => downloadCSV('implementations.csv', shown.map((r) => ({ idea: r.idea.ideaId, title: r.idea.title, project: r.idea.project?.name, owner: r.owner?.name, status: IMPL_STATUS[r.status]?.label, progress: r.progress, start: fmtDate(r.startDate), target: fmtDate(r.targetDate), schedule: r.scheduleStatus, openBlockers: r.openBlockers, plannedSavingsUSD: r.totals.plannedCostSavings, realizedVerifiedSavingsUSD: r.totals.realizedCostSavings })));

  return (
    <>
      <PageHeader eyebrow="Admin portal" title="Implementation tracking" subtitle="Approved ideas move here automatically. Assign owners, plan milestones and record measured results." actions={<button className="btn-secondary" onClick={exportCsv}><Download size={16} /> Export CSV</button>} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Approved, not started" value={count('not_started')} icon={Clock} tone="slate" />
        <StatCard label="In flight" value={count('planning') + count('in_progress') + count('on_hold')} icon={Rocket} tone="violet" />
        <StatCard label="Delayed / at risk" value={rows.filter((r) => ['delayed', 'at_risk'].includes(r.scheduleStatus)).length} icon={AlertTriangle} tone="rose" hint={`${rows.reduce((s, r) => s + r.openBlockers, 0)} open blockers`} />
        <StatCard label="Completed" value={count('completed')} icon={CheckCircle2} tone="emerald" />
      </div>
      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <Pills value={status} onChange={setStatus} options={[{ value: 'all', label: 'All', count: rows.length }, ...Object.entries(IMPL_STATUS).map(([k, v]) => ({ value: k, label: v.label, count: count(k) }))]} />
          <div className="relative lg:w-72"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input pl-9" placeholder="Search idea, owner, project…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        </div>
        {shown.length === 0 ? <EmptyState icon={Rocket} title="No implementations" message="Approve an idea in the review workspace to start tracking its implementation." /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-sm">
              <thead><tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-slate-400"><th className="px-5 py-3">Idea</th><th className="px-3 py-3">Owner</th><th className="px-3 py-3">Status</th><th className="px-3 py-3">Progress</th><th className="px-3 py-3">Milestones</th><th className="px-3 py-3">Deadline</th><th className="px-3 py-3">Schedule</th><th className="px-3 py-3 text-right">Savings (planned / verified)</th></tr></thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r._id} className="border-b border-slate-50 hover:bg-slate-50">
                    <td className="px-5 py-3"><Link href={routes.implementation(r.idea._id)} className="font-semibold text-slate-800 hover:text-glow-700"><span className="font-mono text-xs text-slate-400">{r.idea.ideaId}</span> {r.idea.title}</Link><div className="text-xs text-slate-400">{r.idea.project?.name} · by {r.idea.submittedBy?.name}</div></td>
                    <td className="px-3 py-3 text-slate-600">{r.owner?.name || <span className="text-amber-600">Unassigned</span>}</td>
                    <td className="px-3 py-3"><ImplBadge status={r.status} /></td>
                    <td className="w-36 px-3 py-3"><ProgressBar value={r.progress} showLabel tone={r.status === 'completed' ? 'emerald' : 'brand'} /></td>
                    <td className="px-3 py-3 text-xs text-slate-600">{r.milestoneProgress.completed}/{r.milestoneProgress.total} done{r.milestoneProgress.overdue > 0 && <div className="font-medium text-rose-600">{r.milestoneProgress.overdue} overdue</div>}</td>
                    <td className="px-3 py-3 text-xs text-slate-600">{fmtDate(r.targetDate)}</td>
                    <td className="px-3 py-3"><ScheduleBadge status={r.scheduleStatus} />{r.openBlockers > 0 && <div className="mt-1 text-[11px] font-medium text-rose-600">{r.openBlockers} blocker{r.openBlockers > 1 ? 's' : ''}</div>}</td>
                    <td className="px-3 py-3 text-right text-xs"><span className="text-slate-500">{money(r.totals.plannedCostSavings)}</span> / <b className="text-emerald-700">{money(r.totals.realizedCostSavings)}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
