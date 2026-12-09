import { useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, Pencil, Archive, RotateCcw, Building2, Eye, Lock } from 'lucide-react';
import { api, errorText } from '../../services/api';
import { useAsync } from '../../hooks/useAsync';
import { Avatar, Card, EmptyState, ErrorState, Field, Modal, PageHeader, PageLoader, Pills, ProgressBar, cx, Badge } from '../../components/ui';
import { fmtDate, toInputDate, DEPARTMENTS } from '../../utils/format';

/** Checkbox list. Ids in `locked` are always ticked and cannot be unticked (mandatory). */
export function CheckList({ options, value, onChange, empty = 'No users available', locked = [] }) {
  if (!options.length) return <p className="text-sm text-slate-400">{empty}</p>;
  return (
    <div className="scrollbar-thin max-h-48 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-2">
      {options.map((o) => (
        <label key={o._id} className={cx('flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50', locked.includes(o._id) ? 'cursor-not-allowed' : 'cursor-pointer', !o.isActive && o.isActive !== undefined && 'opacity-50')}>
          <input type="checkbox" className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500" checked={locked.includes(o._id) || value.includes(o._id)} disabled={locked.includes(o._id)} onChange={(e) => onChange(e.target.checked ? [...value, o._id] : value.filter((x) => x !== o._id))} />
          <span className="font-medium text-slate-700">{o.name}</span>
          <span className="text-xs text-slate-400">{o.department}{o.isActive === false ? ' · inactive' : ''}</span>
          {locked.includes(o._id) && <span className="ml-auto flex items-center gap-1 text-[11px] font-medium text-glow-700"><Lock size={11} /> Mandatory</span>}
        </label>
      ))}
    </div>
  );
}

const EMPTY = { name: '', code: '', description: '', department: '', owner: '', startDate: '', endDate: '', status: 'active', color: 'indigo', strategicGoals: '', employees: [], reviewers: [] };

function ProjectForm({ initial, users, onClose, onSaved }) {
  const [f, setF] = useState(initial);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    if (!f.name.trim() || !f.code.trim()) return toast.error('Project name and code are required');
    setBusy(true);
    const body = { ...f, owner: f.owner || undefined, strategicGoals: f.strategicGoals.split('\n').map((s) => s.trim()).filter(Boolean) };
    try {
      if (f._id) await api.updateProject(f._id, body);
      else await api.createProject(body);
      toast.success(`Project ${f._id ? 'updated' : 'created'}`);
      onSaved();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} size="lg" title={f._id ? `Edit ${initial.name}` : 'Create project'} footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save project'}</button></>}>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Project name" required><input className="input" value={f.name} onChange={set('name')} /></Field>
        <Field label="Code" required hint="Short unique code, e.g. DEVFLOW"><input className="input uppercase" value={f.code} onChange={set('code')} /></Field>
        <Field label="Description" className="md:col-span-2"><textarea className="input min-h-[70px]" value={f.description} onChange={set('description')} /></Field>
        <Field label="Department"><input className="input" list="depts" value={f.department} onChange={set('department')} /><datalist id="depts">{DEPARTMENTS.map((d) => <option key={d} value={d} />)}</datalist></Field>
        <Field label="Project owner"><select className="input" value={f.owner} onChange={set('owner')}><option value="">—</option>{users.filter((u) => u.role !== 'employee').map((u) => <option key={u._id} value={u._id}>{u.name} ({u.role})</option>)}</select></Field>
        <Field label="Start date"><input type="date" className="input" value={f.startDate} onChange={set('startDate')} /></Field>
        <Field label="End date"><input type="date" className="input" value={f.endDate} onChange={set('endDate')} /></Field>
        <Field label="Status"><select className="input" value={f.status} onChange={set('status')}><option value="active">Active</option><option value="on_hold">On hold</option><option value="completed">Completed</option>{!f.organizationWide && <option value="archived">Archived</option>}</select></Field>
        <Field label="Card colour"><select className="input" value={f.color} onChange={set('color')}>{['indigo', 'violet', 'blue', 'sky', 'amber'].map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Strategic goals" hint="One per line — used by the AI strategic-alignment criterion" className="md:col-span-2"><textarea className="input min-h-[70px]" value={f.strategicGoals} onChange={set('strategicGoals')} /></Field>
        <Field label="Assigned employees">{f.organizationWide
          ? <p className="flex items-start gap-2 rounded-xl border border-glow-200 bg-glow-50 p-3 text-sm text-glow-800"><Lock size={14} className="mt-0.5 shrink-0" /> Every employee is automatically a member of this company-wide project. Membership can't be changed.</p>
          : <CheckList options={users.filter((u) => u.role === 'employee')} value={f.employees} onChange={(v) => setF({ ...f, employees: v })} />}</Field>
        <Field label="Assigned reviewers"><CheckList options={users.filter((u) => u.role === 'reviewer')} value={f.reviewers} onChange={(v) => setF({ ...f, reviewers: v })} /></Field>
      </div>
    </Modal>
  );
}

function ProjectDetail({ project, onClose }) {
  const s = project.stats;
  return (
    <Modal open onClose={onClose} size="lg" title={project.name} subtitle={`${project.code} · ${project.department} · owner ${project.owner?.name || '—'}`} footer={<button className="btn-secondary" onClick={onClose}>Close</button>}>
      <p className="text-sm text-slate-600">{project.description}</p>
      <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-6">
        {[['Total', s.total], ['Pending', s.pending], ['Approved', s.approved], ['Rejected', s.rejected], ['Revision', s.needsRevision], ['Implemented', s.implemented]].map(([l, v]) => (
          <div key={l} className="rounded-xl bg-slate-50 p-3 text-center"><div className="text-xl font-bold text-slate-900">{v ?? 0}</div><div className="text-[10px] uppercase tracking-wide text-slate-400">{l}</div></div>
        ))}
      </div>
      <div className="mt-4"><div className="mb-1 flex justify-between text-xs text-slate-500"><span>{fmtDate(project.startDate)} → {fmtDate(project.endDate)}</span><span>{project.timelinePct ?? 0}% elapsed</span></div><ProgressBar value={project.timelinePct} /></div>
      {project.strategicGoals?.length > 0 && <div className="mt-4"><div className="label">Strategic goals</div><ul className="list-disc pl-5 text-sm text-slate-600">{project.strategicGoals.map((g) => <li key={g}>{g}</li>)}</ul></div>}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {[['Employees', project.employees], ['Reviewers', project.reviewers]].map(([l, list]) => (
          <div key={l}><div className="label">{l} ({list.length})</div><div className="space-y-1.5">{list.map((u) => <div key={u._id} className="flex items-center gap-2 text-sm"><Avatar name={u.name} size="sm" /> {u.name} <span className="text-xs text-slate-400">{u.department}</span></div>)}</div></div>
        ))}
      </div>
    </Modal>
  );
}

export default function ProjectManagement() {
  const [filter, setFilter] = useState('active');
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const { data, loading, error, reload } = useAsync(async () => {
    const [p, u] = await Promise.all([api.projects({ includeArchived: 'true' }), api.users()]);
    return { projects: p.projects, users: u.users };
  }, []);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const shown = data.projects.filter((p) => (filter === 'all' ? true : filter === 'archived' ? p.status === 'archived' : p.status !== 'archived'));
  const toForm = (p) => ({ ...EMPTY, ...p, owner: p.owner?._id || '', startDate: toInputDate(p.startDate), endDate: toInputDate(p.endDate), strategicGoals: (p.strategicGoals || []).join('\n'), employees: p.employees.map((u) => u._id), reviewers: p.reviewers.map((u) => u._id) });
  const archive = async (p) => {
    const archived = p.status !== 'archived';
    if (archived && !window.confirm(`Archive ${p.name}? Its ideas stay available, but it is hidden from employees.`)) return;
    try { await api.archiveProject(p._id, archived); toast.success(archived ? 'Project archived' : 'Project restored'); reload(true); } catch (e) { toast.error(errorText(e)); }
  };
  return (
    <>
      <PageHeader eyebrow="Admin portal" title="Project management" subtitle="Create projects, assign people and track project-level idea statistics" actions={<button className="btn-primary" onClick={() => setEditing(EMPTY)}><Plus size={16} /> New project</button>} />
      <div className="mb-4"><Pills value={filter} onChange={setFilter} options={[{ value: 'active', label: 'Active' }, { value: 'archived', label: 'Archived' }, { value: 'all', label: 'All' }]} /></div>
      <Card>
        {shown.length === 0 ? <EmptyState icon={Building2} title="No projects" /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead><tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-slate-400"><th className="px-5 py-3">Project</th><th className="px-3 py-3">Owner</th><th className="px-3 py-3">People</th><th className="px-3 py-3">Ideas</th><th className="px-3 py-3">Timeline</th><th className="px-3 py-3">Status</th><th className="px-5 py-3 text-right">Actions</th></tr></thead>
              <tbody>
                {shown.map((p) => (
                  <tr key={p._id} className="border-b border-slate-50 hover:bg-slate-50">
                    <td className="px-5 py-3"><div className="flex items-center gap-2 font-semibold text-slate-800">{p.name}{p.organizationWide && <Badge className="whitespace-nowrap bg-glow-50 text-glow-700" title="Every employee is a member">Mandatory</Badge>}</div><div className="text-xs text-slate-400">{p.code} · {p.department}</div></td>
                    <td className="px-3 py-3 text-slate-600">{p.owner?.name || '—'}</td>
                    <td className="px-3 py-3 text-xs text-slate-600">{p.employees.length} employees<br />{p.reviewers.length} reviewers</td>
                    <td className="px-3 py-3 text-xs text-slate-600"><b className="text-sm text-slate-900">{p.stats.total}</b> total · {p.stats.pending} pending<br />{p.stats.approved} approved · {p.stats.implemented} implemented</td>
                    <td className="w-44 px-3 py-3"><div className="text-xs text-slate-400">{fmtDate(p.startDate)} → {fmtDate(p.endDate)}</div><ProgressBar value={p.timelinePct} className="mt-1" /></td>
                    <td className="px-3 py-3"><Badge className={p.status === 'archived' ? 'bg-slate-100 text-slate-500' : p.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}>{p.status.replace('_', ' ')}</Badge></td>
                    <td className="px-5 py-3"><div className="flex justify-end gap-1">
                      <button className="btn-ghost btn-sm" onClick={() => setViewing(p)} title="View details"><Eye size={14} /></button>
                      <button className="btn-ghost btn-sm" onClick={() => setEditing(toForm(p))} title="Edit"><Pencil size={14} /></button>
                      {p.organizationWide
                        ? <span className="btn-ghost btn-sm cursor-not-allowed opacity-40" title="The mandatory Organization project can't be archived"><Lock size={14} /></span>
                        : <button className="btn-ghost btn-sm" onClick={() => archive(p)} title={p.status === 'archived' ? 'Restore' : 'Archive'}>{p.status === 'archived' ? <RotateCcw size={14} /> : <Archive size={14} />}</button>}
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {editing && <ProjectForm initial={editing} users={data.users} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(true); }} />}
      {viewing && <ProjectDetail project={viewing} onClose={() => setViewing(null)} />}
    </>
  );
}
