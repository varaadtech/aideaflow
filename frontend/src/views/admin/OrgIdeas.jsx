'use client';
import { useMemo, useState } from 'react';
import { Filter, Download, RotateCcw } from 'lucide-react';
import { api } from '../../services/api';
import { useAsync } from '../../hooks/useAsync';
import { Card, ErrorState, PageHeader, PageLoader, Field } from '../../components/ui';
import { IdeaTable } from '../../components/ideas';
import { STATUS, IMPL_STATUS, downloadCSV, fmtDate } from '../../utils/format';

const EMPTY = { project: '', department: '', employee: '', reviewer: '', status: '', from: '', to: '', minScore: '', maxScore: '', implStatus: '', q: '' };

export default function OrgIdeas() {
  const [f, setF] = useState(EMPTY);
  const meta = useAsync(async () => {
    const [p, u] = await Promise.all([api.projects({ includeArchived: 'true' }), api.users()]);
    return { projects: p.projects, users: u.users };
  }, []);
  const key = JSON.stringify(f);
  const { data, loading, error, reload } = useAsync(() => api.ideas({ ...f, sort: 'newest' }), [key]);
  const departments = useMemo(() => [...new Set((meta.data?.users || []).map((u) => u.department).concat((data?.ideas || []).map((i) => i.department)))].filter(Boolean).sort(), [meta.data, data]);
  if (meta.loading && !meta.data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const exportCsv = () => downloadCSV('organization-ideas.csv', (data?.ideas || []).map((i) => ({ id: i.ideaId, title: i.title, department: i.department, project: i.project?.name, submittedBy: i.submittedBy?.name, submitted: fmtDate(i.submittedAt), status: STATUS[i.status]?.label, aiScore: i.aiScore, implementation: i.implementation ? IMPL_STATUS[i.implementation.status]?.label : '' })));
  return (
    <>
      <PageHeader eyebrow="Admin portal" title="Organization ideas" subtitle="Every idea across every project — open any idea to see full details, AI analysis and the audit trail" actions={<button className="btn-secondary" onClick={exportCsv}><Download size={16} /> Export CSV</button>} />
      <Card className="mb-6 p-4">
        <div className="mb-3 flex items-center justify-between"><div className="flex items-center gap-2 text-sm font-semibold text-slate-700"><Filter size={15} /> Filters</div><button className="btn-ghost btn-sm" onClick={() => setF(EMPTY)}><RotateCcw size={13} /> Reset</button></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
          <Field label="Search"><input className="input" value={f.q} onChange={set('q')} placeholder="Title or ID" /></Field>
          <Field label="Project"><select className="input" value={f.project} onChange={set('project')}><option value="">All</option>{meta.data.projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}</select></Field>
          <Field label="Department"><select className="input" value={f.department} onChange={set('department')}><option value="">All</option>{departments.map((d) => <option key={d}>{d}</option>)}</select></Field>
          <Field label="Employee"><select className="input" value={f.employee} onChange={set('employee')}><option value="">All</option>{meta.data.users.filter((u) => u.role === 'employee').map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}</select></Field>
          <Field label="Reviewer"><select className="input" value={f.reviewer} onChange={set('reviewer')}><option value="">All</option>{meta.data.users.filter((u) => u.role === 'reviewer').map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}</select></Field>
          <Field label="Status"><select className="input" value={f.status} onChange={set('status')}><option value="">All</option><option value="pending">Pending (submitted + under review)</option>{Object.entries(STATUS).filter(([k]) => k !== 'draft').map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></Field>
          <Field label="Submitted from"><input type="date" className="input" value={f.from} onChange={set('from')} /></Field>
          <Field label="Submitted to"><input type="date" className="input" value={f.to} onChange={set('to')} /></Field>
          <Field label="Min AI score"><input type="number" min="0" max="100" className="input" value={f.minScore} onChange={set('minScore')} /></Field>
          <Field label="Max AI score"><input type="number" min="0" max="100" className="input" value={f.maxScore} onChange={set('maxScore')} /></Field>
          <Field label="Implementation"><select className="input" value={f.implStatus} onChange={set('implStatus')}><option value="">Any</option>{Object.entries(IMPL_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></Field>
        </div>
      </Card>
      <Card>
        <div className="border-b border-slate-100 px-5 py-3 text-sm text-slate-500">{loading ? 'Loading…' : `${data?.ideas.length || 0} ideas`}</div>
        {data && <IdeaTable ideas={data.ideas} showSubmitter emptyTitle="No ideas match these filters" />}
      </Card>
    </>
  );
}
