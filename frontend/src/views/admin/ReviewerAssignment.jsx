'use client';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Save, UserCheck, AlertTriangle } from 'lucide-react';
import { api, errorText } from '../../services/api';
import { useAsync } from '../../hooks/useAsync';
import { Avatar, Card, CardHeader, ErrorState, PageHeader, PageLoader, cx } from '../../components/ui';

/** Matrix of projects × reviewers. Saving updates each changed project's reviewer list. */
export default function ReviewerAssignment() {
  const { data, loading, error, reload } = useAsync(async () => {
    const [p, u] = await Promise.all([api.projects(), api.users({ role: 'reviewer' })]);
    return { projects: p.projects, reviewers: u.users.filter((x) => x.role === 'reviewer') };
  }, []);
  const [matrix, setMatrix] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (data) setMatrix(Object.fromEntries(data.projects.map((p) => [p._id, p.reviewers.map((r) => r._id)])));
  }, [data]);

  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const original = Object.fromEntries(data.projects.map((p) => [p._id, p.reviewers.map((r) => r._id).sort().join(',')]));
  const changed = data.projects.filter((p) => (matrix[p._id] || []).slice().sort().join(',') !== original[p._id]);
  const toggle = (pid, rid) => setMatrix((m) => ({ ...m, [pid]: m[pid]?.includes(rid) ? m[pid].filter((x) => x !== rid) : [...(m[pid] || []), rid] }));

  const save = async () => {
    setBusy(true);
    try {
      for (const p of changed) await api.setProjectReviewers(p._id, matrix[p._id]);
      toast.success(`Updated reviewers for ${changed.length} project${changed.length === 1 ? '' : 's'}`);
      reload(true);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const load = (rid) => data.projects.filter((p) => matrix[p._id]?.includes(rid));
  const pendingFor = (rid) => load(rid).reduce((s, p) => s + (p.stats?.pending || 0), 0);

  return (
    <>
      <PageHeader eyebrow="Admin portal" title="Reviewer assignment" subtitle="Choose which reviewers evaluate ideas in each project. Reviewers only see ideas from their assigned projects."
        actions={<button className="btn-primary" disabled={!changed.length || busy} onClick={save}><Save size={16} /> {busy ? 'Saving…' : changed.length ? `Save ${changed.length} change${changed.length === 1 ? '' : 's'}` : 'No changes'}</button>} />
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-slate-100">
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-400">Project</th>
                {data.reviewers.map((r) => (
                  <th key={r._id} className={cx('px-3 py-3 text-center', !r.isActive && 'opacity-50')}>
                    <div className="flex flex-col items-center gap-1"><Avatar name={r.name} size="sm" /><span className="text-xs font-semibold text-slate-700">{r.name}</span><span className="text-[10px] font-normal text-slate-400">{r.department}{!r.isActive && ' · inactive'}</span></div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.projects.map((p) => {
                const none = !(matrix[p._id] || []).length;
                return (
                  <tr key={p._id} className={cx('border-b border-slate-50', changed.includes(p) && 'bg-brand-50/40')}>
                    <td className="px-5 py-3">
                      <div className="font-semibold text-slate-800">{p.name}</div>
                      <div className="text-xs text-slate-400">{p.code} · {p.stats?.pending || 0} pending ideas</div>
                      {none && <div className="mt-1 flex items-center gap-1 text-xs font-medium text-amber-600"><AlertTriangle size={12} /> No reviewer assigned</div>}
                    </td>
                    {data.reviewers.map((r) => (
                      <td key={r._id} className="px-3 py-3 text-center">
                        <input type="checkbox" aria-label={`${r.name} reviews ${p.name}`} className="h-5 w-5 cursor-pointer rounded border-slate-300 text-brand-600 focus:ring-brand-500" checked={matrix[p._id]?.includes(r._id) || false} onChange={() => toggle(p._id, r._id)} />
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
      <Card className="mt-6">
        <CardHeader title="Reviewer workload" subtitle="Based on the assignments above (including unsaved changes)" icon={UserCheck} />
        <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-3">
          {data.reviewers.map((r) => (
            <div key={r._id} className="flex items-center gap-3 rounded-xl border border-slate-100 p-3">
              <Avatar name={r.name} />
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-slate-800">{r.name}</div>
                <div className="truncate text-xs text-slate-400">{load(r._id).map((p) => p.code).join(', ') || 'No projects'}</div>
              </div>
              <div className="text-right"><div className="text-lg font-bold text-slate-900">{pendingFor(r._id)}</div><div className="text-[10px] uppercase text-slate-400">pending</div></div>
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}
