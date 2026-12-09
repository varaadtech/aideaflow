'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useQueryParam } from '../../lib/useQueryParam';
import { routes } from '../../lib/routes';
import { ArrowLeft, Search } from 'lucide-react';
import { api } from '../../services/api';
import { useAsync } from '../../hooks/useAsync';
import { Card, ErrorState, PageHeader, PageLoader, Pills } from '../../components/ui';
import { IdeaTable } from '../../components/ideas';

const FILTERS = [
  ['all', 'All Ideas'], ['submitted', 'Submitted'], ['under_review', 'Under Review'], ['pending', 'Pending'], ['approved', 'Approved'],
  ['rejected', 'Rejected'], ['needs_revision', 'Needs Revision'], ['parked', 'Parked'], ['in_implementation', 'In Implementation'], ['implemented', 'Implemented'],
];
const matches = (i, f) => f === 'all' || (f === 'pending' ? ['submitted', 'under_review'].includes(i.status) : f === 'approved' ? i.status === 'approved' : i.status === f);

/** Ideas in one project (or, in queue mode, all pending ideas across assigned projects). */
export default function ProjectIdeas({ queue }) {
  const queryId = useQueryParam('id');
  const projectId = queue ? undefined : queryId;
  const [filter, setFilter] = useState(queue ? 'pending' : 'all');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState(queue ? 'oldest' : 'newest');
  const { data, loading, error, reload } = useAsync(async () => {
    const [ideas, project] = await Promise.all([api.ideas({ project: projectId, sort }), projectId ? api.project(projectId) : null]);
    return { ideas: ideas.ideas, project: project?.project };
  }, [projectId, sort]);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const all = data.ideas;
  const shown = all.filter((i) => matches(i, filter) && (!q || `${i.ideaId} ${i.title} ${i.submittedBy?.name}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <>
      {!queue && <Link href="/reviewer/projects" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800"><ArrowLeft size={15} /> Assigned projects</Link>}
      <PageHeader
        eyebrow={queue ? 'Reviewer portal' : data.project?.code}
        title={queue ? 'Review queue' : data.project?.name}
        subtitle={queue ? 'All ideas across your assigned projects' : data.project?.description}
      />
      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4">
          <Pills value={filter} onChange={setFilter} options={FILTERS.map(([v, l]) => ({ value: v, label: l, count: all.filter((i) => matches(i, v)).length }))} />
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input pl-9" placeholder="Search title, ID or submitter…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <select className="input sm:w-48" value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="score">Highest AI score</option><option value="updated">Recently updated</option>
            </select>
          </div>
        </div>
        <IdeaTable ideas={shown} showSubmitter showProject={queue} emptyTitle="No ideas in this view" emptyMessage="Try another filter." />
      </Card>
    </>
  );
}
