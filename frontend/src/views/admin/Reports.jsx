'use client';
import { routes } from '../../lib/routes';
import { useState } from 'react';
import Link from 'next/link';
import { Download, Trophy, Users, Gauge, ScrollText, Filter, Bot, Flag } from 'lucide-react';
import { ResponsiveContainer, ScatterChart, Scatter, XAxis, YAxis, ZAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import { api } from '../../services/api';
import { useAsync } from '../../hooks/useAsync';
import { Card, CardHeader, ErrorState, PageHeader, PageLoader, StatusBadge, Tabs, Badge, Avatar } from '../../components/ui';
import { ChartCard, Bars, SERIES } from '../../components/charts';
import { downloadCSV, fmtDateTime, scoreTone, turnaround, STATUS } from '../../utils/format';

function Table({ head, children }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead><tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-slate-400">{head.map((h, i) => <th key={h} className={i === 0 ? 'px-5 py-3' : 'px-3 py-3'}>{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
const Csv = ({ name, rows }) => <button className="btn-ghost btn-sm" onClick={() => downloadCSV(name, rows)} disabled={!rows.length}><Download size={14} /> CSV</button>;

function AiVsHuman({ rows }) {
  const approved = rows.filter((r) => r.decision === 'Approved');
  const rejected = rows.filter((r) => r.decision === 'Rejected');
  const Tip = ({ active, payload }) => (active && payload?.length ? <div className="rounded-lg bg-white px-3 py-2 text-xs shadow-lift ring-1 ring-slate-200"><b>{payload[0].payload.ideaId}</b> · AI score {payload[0].payload.aiScore} · human decision: {payload[0].payload.decision}</div> : null);
  return (
    <ResponsiveContainer>
      <ScatterChart margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
        <CartesianGrid stroke="#eef2f7" />
        <XAxis type="number" dataKey="aiScore" name="AI score" domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} label={{ value: 'AI weighted score', position: 'insideBottom', offset: -2, fontSize: 11, fill: '#94a3b8' }} />
        <YAxis type="number" dataKey="y" domain={[0, 1]} ticks={[0.25, 0.75]} tickFormatter={(v) => (v > 0.5 ? 'Approved' : 'Rejected')} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} width={80} />
        <ZAxis range={[90, 90]} />
        <Tooltip content={<Tip />} cursor={{ strokeDasharray: '3 3' }} />
        <Legend iconType="circle" iconSize={8} />
        <Scatter name="Approved by reviewer" data={approved.map((r, i) => ({ ...r, y: 0.75 + ((i % 5) - 2) * 0.04 }))} fill={SERIES[2]} stroke="#fff" strokeWidth={2} />
        <Scatter name="Rejected by reviewer" data={rejected.map((r, i) => ({ ...r, y: 0.25 + ((i % 5) - 2) * 0.04 }))} fill={SERIES[1]} stroke="#fff" strokeWidth={2} />
      </ScatterChart>
    </ResponsiveContainer>
  );
}

function AuditLog() {
  const [q, setQ] = useState('');
  const { data, loading, error, reload } = useAsync(() => api.audit({ limit: 500 }), []);
  if (loading && !data) return <div className="p-10 text-center text-sm text-slate-400">Loading audit log…</div>;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const logs = data.logs.filter((l) => !q || `${l.actorName} ${l.action} ${l.entity} ${JSON.stringify(l.details || {})}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Card>
      <CardHeader title="Audit log" subtitle="Immutable record of authentication, administration, decisions and implementation changes" icon={ScrollText}
        action={<div className="flex items-center gap-2"><input className="input h-9 w-56" placeholder="Filter…" value={q} onChange={(e) => setQ(e.target.value)} /><Csv name="audit-log.csv" rows={logs.map((l) => ({ at: fmtDateTime(l.createdAt), actor: l.actorName, role: l.actorRole, action: l.action, entity: l.entity, entityId: l.entityId, details: JSON.stringify(l.details || {}) }))} /></div>} />
      <Table head={['When', 'Actor', 'Action', 'Entity', 'Details']}>
        {logs.map((l) => (
          <tr key={l._id} className="border-b border-slate-50 align-top">
            <td className="whitespace-nowrap px-5 py-2.5 text-xs text-slate-500">{fmtDateTime(l.createdAt)}</td>
            <td className="px-3 py-2.5"><div className="font-medium text-slate-700">{l.actorName || 'System'}</div><div className="text-[11px] text-slate-400">{l.actorRole}</div></td>
            <td className="px-3 py-2.5"><Badge className="bg-slate-100 font-mono text-slate-700">{l.action}</Badge></td>
            <td className="px-3 py-2.5 text-xs text-slate-500">{l.entity}</td>
            <td className="max-w-md px-3 py-2.5"><code className="line-clamp-2 break-all text-[11px] text-slate-500">{l.details ? JSON.stringify(l.details) : ''}</code></td>
          </tr>
        ))}
      </Table>
      {!logs.length && <p className="p-6 text-center text-sm text-slate-400">No entries.</p>}
    </Card>
  );
}

export default function Reports() {
  const [tab, setTab] = useState('overview');
  const { data, loading, error, reload } = useAsync(() => api.reports(), []);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const agree = data.aiVsHuman.filter((r) => (r.aiScore >= 60) === (r.decision === 'Approved')).length;
  const ms = data.milestoneStats;

  return (
    <>
      <PageHeader eyebrow="Admin portal" title="Reports" subtitle="Pipeline, people and decision analytics with CSV export" />
      <Tabs className="mb-6" value={tab} onChange={setTab} tabs={[{ value: 'overview', label: 'Pipeline & AI' }, { value: 'people', label: 'Contributors & reviewers' }, { value: 'audit', label: 'Audit log' }]} />

      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard title="Idea funnel" subtitle="Submitted → implemented" icon={Filter} action={<Csv name="funnel.csv" rows={data.funnel} />}>
              <Bars data={data.funnel} xKey="stage" layout="vertical" series={[{ key: 'value', name: 'Ideas', color: SERIES[0] }]} />
            </ChartCard>
            <ChartCard title="AI score vs. human decision" subtitle={data.aiVsHuman.length ? `AI score ≥ 60 matched the reviewer's decision in ${agree} of ${data.aiVsHuman.length} cases. AI scores are advisory only.` : 'Advisory AI score compared with final reviewer decisions'} icon={Bot} empty={!data.aiVsHuman.length}>
              <AiVsHuman rows={data.aiVsHuman} />
            </ChartCard>
          </div>
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader title="Top-scoring ideas" subtitle="By advisory AI weighted score" icon={Trophy} action={<Csv name="top-ideas.csv" rows={data.topIdeas.map(({ _id, ...r }) => ({ ...r, status: STATUS[r.status]?.label }))} />} />
              <Table head={['Idea', 'Project', 'Submitted by', 'Status', 'AI score']}>
                {data.topIdeas.map((i) => (
                  <tr key={i._id} className="border-b border-slate-50 hover:bg-slate-50">
                    <td className="px-5 py-2.5"><Link href={routes.idea('admin', i._id)} className="font-medium text-slate-800 hover:text-glow-700"><span className="font-mono text-xs text-slate-400">{i.ideaId}</span> {i.title}</Link></td>
                    <td className="px-3 py-2.5 text-xs text-slate-500">{i.project}</td>
                    <td className="px-3 py-2.5 text-xs text-slate-500">{i.submittedBy}</td>
                    <td className="px-3 py-2.5"><StatusBadge status={i.status} /></td>
                    <td className={`px-3 py-2.5 text-right font-bold ${scoreTone(i.aiScore)}`}>{i.aiScore}</td>
                  </tr>
                ))}
              </Table>
            </Card>
            <Card>
              <CardHeader title="Milestone delivery" icon={Flag} />
              <div className="space-y-3 p-5">
                {[['Total milestones', ms.total, 'text-slate-900'], ['Completed', ms.completed, 'text-emerald-600'], ['Delayed', ms.delayed, 'text-rose-600'], ['On-time completion', ms.total ? `${Math.round((ms.completed / ms.total) * 100)}%` : '—', 'text-brand-600']].map(([l, v, c]) => (
                  <div key={l} className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3"><span className="text-sm text-slate-600">{l}</span><span className={`text-xl font-bold ${c}`}>{v}</span></div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}

      {tab === 'people' && (
        <div className="space-y-6">
          <Card>
            <CardHeader title="Employee contributions" icon={Users} action={<Csv name="contributors.csv" rows={data.contributors} />} />
            <Table head={['Employee', 'Department', 'Submitted', 'Approved', 'Implemented', 'Avg AI score']}>
              {data.contributors.map((c) => (
                <tr key={c.name} className="border-b border-slate-50">
                  <td className="px-5 py-2.5"><div className="flex items-center gap-2"><Avatar name={c.name} size="sm" /><span className="font-medium text-slate-800">{c.name}</span></div></td>
                  <td className="px-3 py-2.5 text-slate-500">{c.department}</td>
                  <td className="px-3 py-2.5 font-semibold text-slate-800">{c.submitted}</td>
                  <td className="px-3 py-2.5 text-emerald-700">{c.approved}</td>
                  <td className="px-3 py-2.5 text-indigo-700">{c.implemented}</td>
                  <td className={`px-3 py-2.5 font-semibold ${scoreTone(c.avgScore)}`}>{c.avgScore ?? '—'}</td>
                </tr>
              ))}
            </Table>
          </Card>
          <Card>
            <CardHeader title="Reviewer performance" icon={Gauge} action={<Csv name="reviewer-performance.csv" rows={data.reviewerPerformance} />} />
            <Table head={['Reviewer', 'Decisions', 'Approved', 'Rejected', 'Revisions requested', 'Avg turnaround']}>
              {data.reviewerPerformance.map((r) => (
                <tr key={r.name} className="border-b border-slate-50">
                  <td className="px-5 py-2.5"><div className="flex items-center gap-2"><Avatar name={r.name} size="sm" /><div><div className="font-medium text-slate-800">{r.name}</div><div className="text-[11px] text-slate-400">{r.role}</div></div></div></td>
                  <td className="px-3 py-2.5 font-semibold text-slate-800">{r.decisions}</td>
                  <td className="px-3 py-2.5 text-emerald-700">{r.approved}</td>
                  <td className="px-3 py-2.5 text-rose-700">{r.rejected}</td>
                  <td className="px-3 py-2.5 text-orange-700">{r.revisions}</td>
                  <td className="px-3 py-2.5 text-slate-600">{turnaround(r.avgTurnaroundHours)}</td>
                </tr>
              ))}
            </Table>
          </Card>
        </div>
      )}

      {tab === 'audit' && <AuditLog />}
    </>
  );
}
