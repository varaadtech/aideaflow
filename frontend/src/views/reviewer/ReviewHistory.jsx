'use client';
import { routes } from '../../lib/routes';
import { useState } from 'react';
import Link from 'next/link';
import { History } from 'lucide-react';
import { api } from '../../services/api';
import { useAsync } from '../../hooks/useAsync';
import { Card, EmptyState, ErrorState, PageHeader, PageLoader, Pills, StatusBadge } from '../../components/ui';
import { REVIEW_ACTION, fmtDateTime, downloadCSV } from '../../utils/format';

export default function ReviewHistory() {
  const [action, setAction] = useState('all');
  const { data, loading, error, reload } = useAsync(() => api.myReviews(), []);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const all = data.reviews.filter((r) => r.idea);
  const shown = action === 'all' ? all : all.filter((r) => r.action === action);
  const exportCsv = () => downloadCSV('review-history.csv', shown.map((r) => ({ date: fmtDateTime(r.createdAt), idea: r.idea.ideaId, title: r.idea.title, action: REVIEW_ACTION[r.action].label, from: r.previousStatus, to: r.newStatus, comments: r.comments, aiScoreAtDecision: r.aiScoreAtDecision })));
  return (
    <>
      <PageHeader eyebrow="Reviewer portal" title="Review history" subtitle="Your complete, immutable decision trail" actions={<button className="btn-secondary" onClick={exportCsv} disabled={!shown.length}>Export CSV</button>} />
      <div className="mb-4"><Pills value={action} onChange={setAction} options={[{ value: 'all', label: 'All', count: all.length }, ...Object.entries(REVIEW_ACTION).map(([k, v]) => ({ value: k, label: v.label, count: all.filter((r) => r.action === k).length }))]} /></div>
      <Card>
        {shown.length === 0 ? <EmptyState icon={History} title="No decisions yet" /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead><tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-slate-400"><th className="px-5 py-3">Date</th><th className="px-3 py-3">Idea</th><th className="px-3 py-3">Action</th><th className="px-3 py-3">Status change</th><th className="px-5 py-3">Comments</th></tr></thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r._id} className="border-b border-slate-50 align-top hover:bg-slate-50">
                    <td className="whitespace-nowrap px-5 py-3 text-xs text-slate-500">{fmtDateTime(r.createdAt)}</td>
                    <td className="px-3 py-3"><Link href={routes.idea('reviewer', r.idea._id)} className="font-semibold text-slate-800 hover:text-brand-700"><span className="font-mono text-xs text-slate-400">{r.idea.ideaId}</span> {r.idea.title}</Link><div className="text-xs text-slate-400">{r.idea.project?.name} · {r.idea.submittedBy?.name}</div></td>
                    <td className="px-3 py-3 font-medium text-slate-700">{REVIEW_ACTION[r.action]?.label}</td>
                    <td className="px-3 py-3"><div className="flex flex-wrap items-center gap-1"><StatusBadge status={r.previousStatus} /> → <StatusBadge status={r.newStatus} /></div></td>
                    <td className="max-w-md px-5 py-3 text-slate-600">{r.comments || <span className="text-slate-300">—</span>}</td>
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
