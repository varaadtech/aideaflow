import { useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, Pencil, UserX, UserCheck, Users, Search } from 'lucide-react';
import { api, errorText } from '../../services/api';
import { useAsync } from '../../hooks/useAsync';
import { useAuth } from '../../context/AuthContext';
import { Avatar, Card, EmptyState, ErrorState, Field, Modal, PageHeader, PageLoader, Pills, Badge, cx } from '../../components/ui';
import { CheckList } from './ProjectManagement';
import { DEPARTMENTS, fmtDate } from '../../utils/format';

const ROLE_CLS = { admin: 'bg-violet-50 text-violet-700', reviewer: 'bg-sky-50 text-sky-700', employee: 'bg-slate-100 text-slate-700' };
const PERMISSIONS = [
  ['implementation:manage', 'Manage implementations they own'],
  ['reports:view', 'View organisation reports'],
  ['ideas:export', 'Export idea data'],
];
const EMPTY = { name: '', username: '', email: '', password: '', role: 'employee', department: '', title: '', isActive: true, assignedProjects: [], permissions: [] };

function UserForm({ initial, projects, onClose, onSaved }) {
  const [f, setF] = useState(initial);
  const [busy, setBusy] = useState(false);
  const isNew = !f._id;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    setBusy(true);
    const body = { ...f, assignedProjects: f.role === 'admin' ? [] : f.assignedProjects };
    if (!isNew && !body.password) delete body.password;
    try {
      if (isNew) await api.createUser(body);
      else await api.updateUser(f._id, body);
      toast.success(`User ${isNew ? 'created' : 'updated'}`);
      onSaved();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} size="lg" title={isNew ? 'Create user' : `Edit ${initial.name}`} footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save user'}</button></>}>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Full name" required><input className="input" value={f.name} onChange={set('name')} /></Field>
        <Field label="Username" required><input className="input" value={f.username} onChange={set('username')} placeholder="firstname.lastname" /></Field>
        <Field label="Email" required><input className="input" type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label={isNew ? 'Password' : 'Reset password'} required={isNew} hint={isNew ? 'At least 8 characters' : 'Leave blank to keep the current password'}><input className="input" type="password" value={f.password} onChange={set('password')} autoComplete="new-password" /></Field>
        <Field label="Role" required><select className="input" value={f.role} onChange={set('role')}><option value="employee">Employee</option><option value="reviewer">Reviewer</option><option value="admin">Admin</option></select></Field>
        <Field label="Department"><input className="input" list="udepts" value={f.department} onChange={set('department')} /><datalist id="udepts">{DEPARTMENTS.map((d) => <option key={d} value={d} />)}</datalist></Field>
        <Field label="Job title"><input className="input" value={f.title} onChange={set('title')} /></Field>
        <Field label="Account status"><select className="input" value={f.isActive ? 'active' : 'inactive'} onChange={(e) => setF({ ...f, isActive: e.target.value === 'active' })}><option value="active">Active</option><option value="inactive">Deactivated</option></select></Field>
        {f.role !== 'admin' ? (
          <Field label={f.role === 'reviewer' ? 'Projects to review' : 'Assigned projects'} className="md:col-span-2">
            <CheckList options={projects.map((p) => ({ _id: p._id, name: p.name, department: p.code }))} value={f.assignedProjects} onChange={(v) => setF({ ...f, assignedProjects: v })} empty="No projects yet"
              locked={f.role === 'employee' ? projects.filter((p) => p.organizationWide).map((p) => p._id) : []} />
          </Field>
        ) : <p className="text-sm text-slate-500 md:col-span-2">Admins have organisation-wide access; project assignment isn't needed.</p>}
        <Field label="Additional permissions" className="md:col-span-2" hint="Role defines core access; these optional flags extend it.">
          <div className="space-y-1.5">
            {PERMISSIONS.map(([k, l]) => (
              <label key={k} className="flex items-center gap-2.5 text-sm text-slate-700">
                <input type="checkbox" className="h-4 w-4 rounded border-slate-300 text-brand-600" checked={f.permissions.includes(k)} onChange={(e) => setF({ ...f, permissions: e.target.checked ? [...f.permissions, k] : f.permissions.filter((x) => x !== k) })} />
                {l} <span className="font-mono text-xs text-slate-400">{k}</span>
              </label>
            ))}
          </div>
        </Field>
      </div>
    </Modal>
  );
}

export default function UserManagement() {
  const { user: me } = useAuth();
  const [role, setRole] = useState('all');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(null);
  const { data, loading, error, reload } = useAsync(async () => {
    const [u, p] = await Promise.all([api.users(), api.projects()]);
    return { users: u.users, projects: p.projects };
  }, []);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const shown = data.users.filter((u) => (role === 'all' || (role === 'inactive' ? !u.isActive : u.role === role)) && (!q || `${u.name} ${u.email} ${u.username} ${u.department}`.toLowerCase().includes(q.toLowerCase())));
  const toggle = async (u) => {
    try { await api.updateUser(u._id, { isActive: !u.isActive }); toast.success(u.isActive ? `${u.name} deactivated` : `${u.name} reactivated`); reload(true); } catch (e) { toast.error(errorText(e)); }
  };
  const count = (r) => data.users.filter((u) => u.role === r).length;
  return (
    <>
      <PageHeader eyebrow="Admin portal" title="User management" subtitle="Create accounts, assign roles, departments and projects" actions={<button className="btn-primary" onClick={() => setEditing(EMPTY)}><Plus size={16} /> New user</button>} />
      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <Pills value={role} onChange={setRole} options={[{ value: 'all', label: 'All', count: data.users.length }, { value: 'employee', label: 'Employees', count: count('employee') }, { value: 'reviewer', label: 'Reviewers', count: count('reviewer') }, { value: 'admin', label: 'Admins', count: count('admin') }, { value: 'inactive', label: 'Deactivated', count: data.users.filter((u) => !u.isActive).length }]} />
          <div className="relative lg:w-72"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input pl-9" placeholder="Search users…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        </div>
        {shown.length === 0 ? <EmptyState icon={Users} title="No users match" /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead><tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-slate-400"><th className="px-5 py-3">User</th><th className="px-3 py-3">Username</th><th className="px-3 py-3">Role</th><th className="px-3 py-3">Department</th><th className="px-3 py-3">Projects</th><th className="px-3 py-3">Status</th><th className="px-5 py-3 text-right">Actions</th></tr></thead>
              <tbody>
                {shown.map((u) => (
                  <tr key={u._id} className={cx('border-b border-slate-50 hover:bg-slate-50', !u.isActive && 'opacity-60')}>
                    <td className="px-5 py-3"><div className="flex items-center gap-3"><Avatar name={u.name} size="sm" /><div><div className="font-semibold text-slate-800">{u.name}</div><div className="text-xs text-slate-400">{u.email}</div></div></div></td>
                    <td className="px-3 py-3 font-mono text-xs text-slate-500">{u.username}</td>
                    <td className="px-3 py-3"><Badge className={ROLE_CLS[u.role]}>{u.role}</Badge></td>
                    <td className="px-3 py-3 text-slate-600">{u.department}<div className="text-xs text-slate-400">{u.title}</div></td>
                    <td className="px-3 py-3 text-xs text-slate-600">{u.role === 'admin' ? <span className="text-slate-400">All (admin)</span> : u.assignedProjects.map((p) => p.code).join(', ') || <span className="text-slate-400">None</span>}</td>
                    <td className="px-3 py-3">{u.isActive ? <Badge className="bg-emerald-50 text-emerald-700">Active</Badge> : <Badge className="bg-rose-50 text-rose-700">Deactivated</Badge>}<div className="mt-0.5 text-[11px] text-slate-400">{u.lastLoginAt ? `Last login ${fmtDate(u.lastLoginAt)}` : 'Never signed in'}</div></td>
                    <td className="px-5 py-3"><div className="flex justify-end gap-1">
                      <button className="btn-ghost btn-sm" title="Edit" onClick={() => setEditing({ ...EMPTY, ...u, password: '', assignedProjects: u.assignedProjects.map((p) => p._id), permissions: u.permissions || [] })}><Pencil size={14} /></button>
                      {String(u._id) !== String(me._id) && <button className="btn-ghost btn-sm" title={u.isActive ? 'Deactivate' : 'Activate'} onClick={() => toggle(u)}>{u.isActive ? <UserX size={14} className="text-rose-500" /> : <UserCheck size={14} className="text-emerald-600" />}</button>}
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {editing && <UserForm initial={editing} projects={data.projects} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(true); }} />}
    </>
  );
}
