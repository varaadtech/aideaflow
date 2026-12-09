'use client';
import { useState } from 'react';
import { api } from '../../services/api';
import { useAsync } from '../../hooks/useAsync';
import { Card, ErrorState, PageHeader, PageLoader, Pills } from '../../components/ui';
import { IdeaTable } from '../../components/ideas';
import { STATUS } from '../../utils/format';

/** All of the employee's ideas across projects. */
export default function MyIdeasPage() {
  const [status, setStatus] = useState('all');
  const [q, setQ] = useState('');
  const { data, loading, error, reload } = useAsync(() => api.ideas(), []);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const all = data.ideas;
  const match = (i, s) => (s === 'pending' ? ['submitted', 'under_review'].includes(i.status) : i.status === s);
  const opts = [{ value: 'all', label: 'All', count: all.length }, ...['draft', 'pending', 'needs_revision', 'approved', 'in_implementation', 'implemented', 'rejected', 'parked'].map((s) => ({ value: s, label: s === 'pending' ? 'Pending review' : STATUS[s].label, count: all.filter((i) => match(i, s)).length })).filter((o) => o.count)];
  const shown = all.filter((i) => (status === 'all' || match(i, status)) && (!q || `${i.ideaId} ${i.title}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <>
      <PageHeader title="My Ideas" subtitle="Every idea you have submitted, across all projects" />
      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <Pills options={opts} value={status} onChange={setStatus} />
          <input className="input lg:max-w-xs" placeholder="Filter by title or ID…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <IdeaTable ideas={shown} emptyTitle="No ideas match" emptyMessage="Open a project from the dashboard to submit a new idea." />
      </Card>
    </>
  );
}
