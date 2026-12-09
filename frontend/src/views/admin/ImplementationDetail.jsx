'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQueryParam } from '../../lib/useQueryParam';
import { routes } from '../../lib/routes';
import toast from 'react-hot-toast';
import { ArrowLeft, Save, Plus, Trash2, CheckCircle2, Flag, MessageSquare, AlertTriangle, Sparkles, Target, Pencil, ShieldCheck, ExternalLink } from 'lucide-react';
import { api, errorText } from '../../services/api';
import { useAsync } from '../../hooks/useAsync';
import { AIBadge, Avatar, Badge, Card, CardHeader, EmptyState, ErrorState, Field, ImplBadge, Modal, PageLoader, ProgressBar, StatusBadge, cx } from '../../components/ui';
import { MetricsTable } from '../../components/ideas';
import { ScheduleBadge } from './ImplementationTracking';
import { IMPL_STATUS, MILESTONE_STATUS, METRIC_KEYS, fmtDate, fmtDateTime, toInputDate, money, num, timeAgo } from '../../utils/format';

function CreatePlan({ idea, owners, onCreated }) {
  const [f, setF] = useState({ owner: '', startDate: '', targetDate: '', status: 'planning' });
  const [busy, setBusy] = useState(false);
  const create = async () => {
    setBusy(true);
    try { const r = await api.createImplementation(idea._id, f); toast.success('Implementation plan created'); onCreated(r.implementation); } catch (e) { toast.error(errorText(e)); } finally { setBusy(false); }
  };
  return (
    <Card className="p-6">
      <h2 className="text-lg font-semibold text-slate-900">Create implementation plan</h2>
      <p className="mt-1 text-sm text-slate-500">{idea.ideaId} “{idea.title}” has no implementation record yet.</p>
      <div className="mt-4 grid gap-4 md:grid-cols-4">
        <Field label="Owner"><select className="input" value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })}><option value="">Unassigned</option>{owners.map((o) => <option key={o._id} value={o._id}>{o.name} · {o.department}</option>)}</select></Field>
        <Field label="Start date"><input type="date" className="input" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} /></Field>
        <Field label="Target date"><input type="date" className="input" value={f.targetDate} onChange={(e) => setF({ ...f, targetDate: e.target.value })} /></Field>
        <Field label="Initial status"><select className="input" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="not_started">Not Started</option><option value="planning">Planning</option><option value="in_progress">In Progress</option></select></Field>
      </div>
      <button className="btn-primary mt-4" disabled={busy || !['approved', 'in_implementation', 'implemented'].includes(idea.status)} onClick={create}><Plus size={16} /> Create plan</button>
      {!['approved', 'in_implementation', 'implemented'].includes(idea.status) && <p className="mt-2 text-xs text-amber-600">Only approved ideas can be implemented.</p>}
    </Card>
  );
}

function PlanForm({ impl, owners, onSaved }) {
  const init = () => ({ owner: impl.owner?._id || '', status: impl.status, startDate: toInputDate(impl.startDate), targetDate: toInputDate(impl.targetDate), progress: impl.progress, completionDetails: impl.completionDetails || '' });
  const [f, setF] = useState(init);
  const [busy, setBusy] = useState(false);
  useEffect(() => setF(init()), [impl]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    setBusy(true);
    try { const r = await api.updateImplementation(impl._id, f); toast.success('Implementation updated'); onSaved(r.implementation); } catch (e) { toast.error(errorText(e)); } finally { setBusy(false); }
  };
  const hasMilestones = impl.milestones.length > 0;
  return (
    <Card>
      <CardHeader title="Plan & status" icon={Target} action={<button className="btn-primary btn-sm" onClick={save} disabled={busy}><Save size={14} /> {busy ? 'Saving…' : 'Save'}</button>} />
      <div className="grid gap-4 p-5 md:grid-cols-2">
        <Field label="Implementation owner"><select className="input" value={f.owner} onChange={set('owner')}><option value="">Unassigned</option>{owners.map((o) => <option key={o._id} value={o._id}>{o.name} · {o.department}</option>)}</select></Field>
        <Field label="Status"><select className="input" value={f.status} onChange={set('status')}>{Object.entries(IMPL_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></Field>
        <Field label="Start date"><input type="date" className="input" value={f.startDate} onChange={set('startDate')} /></Field>
        <Field label="Target completion"><input type="date" className="input" value={f.targetDate} onChange={set('targetDate')} /></Field>
        <Field label={`Progress: ${f.progress}%`} hint={hasMilestones ? 'Recalculated automatically from milestones when a milestone changes' : 'No milestones yet — set progress manually'} className="md:col-span-2">
          <input type="range" min="0" max="100" step="1" className="w-full accent-brand-600" value={f.progress} onChange={set('progress')} />
        </Field>
        <Field label="Completion details" hint="What was delivered, and how it was rolled out" className="md:col-span-2"><textarea className="input min-h-[70px]" value={f.completionDetails} onChange={set('completionDetails')} placeholder={f.status === 'completed' ? 'Describe the delivered outcome…' : 'Filled in on completion'} /></Field>
      </div>
    </Card>
  );
}

function Milestones({ impl, onChange }) {
  const [adding, setAdding] = useState(null);
  const run = async (fn, msg) => { try { const r = await fn(); if (msg) toast.success(msg); onChange(r.implementation); } catch (e) { toast.error(errorText(e)); } };
  const saveNew = async () => {
    if (!adding.title.trim()) return toast.error('Milestone title is required');
    if (adding._id) await run(() => api.updateMilestone(adding._id, adding), 'Milestone updated');
    else await run(() => api.addMilestone(impl._id, adding), 'Milestone added');
    setAdding(null);
  };
  return (
    <Card>
      <CardHeader title="Milestones" subtitle={`${impl.milestones.filter((m) => m.status === 'completed').length} of ${impl.milestones.length} complete`} icon={Flag} action={<button className="btn-secondary btn-sm" onClick={() => setAdding({ title: '', description: '', dueDate: '', status: 'pending' })}><Plus size={14} /> Add</button>} />
      <div className="p-5">
        {impl.milestones.length === 0 ? <p className="text-sm text-slate-400">No milestones yet. Break the work into 3–6 checkpoints with due dates.</p> : (
          <ol className="relative space-y-3 border-l-2 border-slate-100 pl-5">
            {impl.milestones.map((m) => {
              const overdue = m.status !== 'completed' && m.dueDate && new Date(m.dueDate) < new Date();
              return (
                <li key={m._id} className="relative">
                  <span className={cx('absolute -left-[27px] top-1 h-3 w-3 rounded-full ring-4 ring-white', m.status === 'completed' ? 'bg-emerald-500' : overdue || m.status === 'delayed' ? 'bg-rose-500' : m.status === 'in_progress' ? 'bg-violet-500' : 'bg-slate-300')} />
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className={cx('font-medium', m.status === 'completed' ? 'text-slate-500 line-through decoration-slate-300' : 'text-slate-800')}>{m.title}</div>
                      {m.description && <div className="text-xs text-slate-500">{m.description}</div>}
                      <div className={cx('mt-0.5 text-xs', overdue ? 'font-medium text-rose-600' : 'text-slate-400')}>Due {fmtDate(m.dueDate)}{overdue && ' · overdue'}{m.completedAt && ` · completed ${fmtDate(m.completedAt)}`}</div>
                    </div>
                    <div className="flex items-center gap-1">
                      <select aria-label="Milestone status" className={cx('rounded-lg border-0 py-1 pl-2 pr-7 text-xs font-medium ring-1 ring-slate-200', MILESTONE_STATUS[m.status]?.cls)} value={m.status} onChange={(e) => run(() => api.updateMilestone(m._id, { status: e.target.value }))}>
                        {Object.entries(MILESTONE_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                      </select>
                      <button className="btn-ghost btn-sm" title="Edit" onClick={() => setAdding({ ...m, dueDate: toInputDate(m.dueDate) })}><Pencil size={13} /></button>
                      <button className="btn-ghost btn-sm" title="Delete" onClick={() => window.confirm(`Delete milestone “${m.title}”?`) && run(() => api.deleteMilestone(m._id), 'Milestone deleted')}><Trash2 size={13} /></button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
      {adding && (
        <Modal open onClose={() => setAdding(null)} title={adding._id ? 'Edit milestone' : 'Add milestone'} footer={<><button className="btn-secondary" onClick={() => setAdding(null)}>Cancel</button><button className="btn-primary" onClick={saveNew}>Save</button></>}>
          <div className="space-y-4">
            <Field label="Title" required><input className="input" value={adding.title} onChange={(e) => setAdding({ ...adding, title: e.target.value })} /></Field>
            <Field label="Description"><textarea className="input" value={adding.description} onChange={(e) => setAdding({ ...adding, description: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Due date"><input type="date" className="input" value={adding.dueDate} onChange={(e) => setAdding({ ...adding, dueDate: e.target.value })} /></Field>
              <Field label="Status"><select className="input" value={adding.status} onChange={(e) => setAdding({ ...adding, status: e.target.value })}>{Object.entries(MILESTONE_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></Field>
            </div>
          </div>
        </Modal>
      )}
    </Card>
  );
}

function UpdatesAndBlockers({ impl, onChange }) {
  const [update, setUpdate] = useState('');
  const [blocker, setBlocker] = useState('');
  const run = async (fn, msg, reset) => { try { const r = await fn(); toast.success(msg); reset?.(); onChange(r.implementation); } catch (e) { toast.error(errorText(e)); } };
  const open = impl.blockers.filter((b) => !b.resolved);
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader title="Progress updates" icon={MessageSquare} />
        <div className="p-5">
          <div className="flex gap-2"><input className="input" placeholder="Post a progress update…" value={update} onChange={(e) => setUpdate(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && update.trim() && run(() => api.addImplUpdate(impl._id, update), 'Update posted', () => setUpdate(''))} /><button className="btn-primary" disabled={!update.trim()} onClick={() => run(() => api.addImplUpdate(impl._id, update), 'Update posted', () => setUpdate(''))}>Post</button></div>
          <div className="scrollbar-thin mt-4 max-h-80 space-y-3 overflow-y-auto">
            {impl.updates.length === 0 && <p className="text-sm text-slate-400">No updates yet.</p>}
            {[...impl.updates].reverse().map((u) => (
              <div key={u._id} className="flex gap-3"><Avatar name={u.authorName} size="sm" /><div className="min-w-0 flex-1 rounded-xl bg-slate-50 px-3 py-2"><div className="text-xs"><b className="text-slate-700">{u.authorName}</b> <span className="text-slate-400">· {timeAgo(u.at)}</span></div><p className="text-sm text-slate-700">{u.body}</p></div></div>
            ))}
          </div>
        </div>
      </Card>
      <Card>
        <CardHeader title="Blockers" subtitle={`${open.length} open`} icon={AlertTriangle} />
        <div className="p-5">
          <div className="flex gap-2"><input className="input" placeholder="Describe a blocker…" value={blocker} onChange={(e) => setBlocker(e.target.value)} /><button className="btn-danger" disabled={!blocker.trim()} onClick={() => run(() => api.addBlocker(impl._id, blocker), 'Blocker raised — admins notified', () => setBlocker(''))}>Raise</button></div>
          <div className="mt-4 space-y-2">
            {impl.blockers.length === 0 && <p className="text-sm text-slate-400">No blockers recorded.</p>}
            {[...impl.blockers].reverse().map((b) => (
              <div key={b._id} className={cx('flex items-start justify-between gap-3 rounded-xl px-3 py-2 ring-1', b.resolved ? 'bg-slate-50 ring-slate-100' : 'bg-rose-50/60 ring-rose-100')}>
                <div><p className={cx('text-sm', b.resolved ? 'text-slate-400 line-through' : 'text-slate-800')}>{b.description}</p><div className="text-[11px] text-slate-400">Raised by {b.raisedByName} · {fmtDate(b.at)}{b.resolved && ` · resolved ${fmtDate(b.resolvedAt)}`}</div></div>
                <button className="btn-ghost btn-sm shrink-0" onClick={() => run(() => api.updateBlocker(impl._id, b._id, !b.resolved), b.resolved ? 'Blocker reopened' : 'Blocker resolved')}>{b.resolved ? 'Reopen' : <><CheckCircle2 size={13} /> Resolve</>}</button>
              </div>
            ))}
          </div>
        </div>
      </Card>
    </div>
  );
}

function MetricForm({ initial, onClose, onSave }) {
  const [f, setF] = useState(initial);
  const pick = (key) => { const k = METRIC_KEYS.find((x) => x.key === key); setF({ ...f, key, label: f.label && f._id ? f.label : k.label, unit: k.unit }); };
  return (
    <Modal open onClose={onClose} title={f._id ? 'Edit metric' : 'Add impact metric'} subtitle="Planned = target/estimate. Actual = measured result. Only an admin-verified actual counts as realized." footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={() => onSave(f)}>Save metric</button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Metric type"><select className="input" value={f.key} disabled={!!f._id} onChange={(e) => pick(e.target.value)}>{METRIC_KEYS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}</select></Field>
        <Field label="Unit"><input className="input" value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} /></Field>
        <Field label="Label" required className="sm:col-span-2"><input className="input" value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} /></Field>
        <Field label="Planned (target)"><input type="number" className="input" value={f.planned ?? ''} onChange={(e) => setF({ ...f, planned: e.target.value })} /></Field>
        <Field label="Actual (measured)" hint="Leave blank until measured"><input type="number" className="input" value={f.actual ?? ''} onChange={(e) => setF({ ...f, actual: e.target.value, verified: false })} /></Field>
        <Field label="Measurement notes" className="sm:col-span-2"><input className="input" value={f.notes || ''} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="Source, period, method…" /></Field>
        <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2"><input type="checkbox" className="h-4 w-4 rounded border-slate-300 text-emerald-600" disabled={f.actual === '' || f.actual == null} checked={!!f.verified} onChange={(e) => setF({ ...f, verified: e.target.checked })} /> I have verified this actual value against source data</label>
      </div>
    </Modal>
  );
}

function ImpactSection({ impl, onChange }) {
  const [editing, setEditing] = useState(null);
  const [analysis, setAnalysis] = useState(impl.impactNarrative ? { narrative: impl.impactNarrative } : null);
  const [busy, setBusy] = useState(false);
  const run = async (fn, msg) => { try { const r = await fn(); toast.success(msg); onChange(r.implementation); } catch (e) { toast.error(errorText(e)); } };
  const save = async (f) => {
    if (!f.label?.trim()) return toast.error('Label is required');
    if (f._id) await run(() => api.updateMetric(f._id, { label: f.label, unit: f.unit, notes: f.notes, planned: f.planned, actual: f.actual, verified: f.verified }), 'Metric updated');
    else await run(() => api.addMetric(impl._id, f), 'Metric added');
    setEditing(null);
  };
  const analyse = async () => {
    setBusy(true);
    try { setAnalysis(await api.impactAnalysis(impl._id)); } catch (e) { toast.error(errorText(e)); } finally { setBusy(false); }
  };
  const t = impl.impact.totals;
  const est = impl.impact.aiEstimate;
  return (
    <Card>
      <CardHeader title="Impact metrics" subtitle="Planned targets vs. measured results" icon={Target} action={<button className="btn-secondary btn-sm" onClick={() => setEditing({ key: 'cost_savings', label: 'Annual cost savings', unit: 'USD/yr', planned: '', actual: '', notes: '', verified: false })}><Plus size={14} /> Add metric</button>} />
      <div className="space-y-5 p-5">
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="rounded-xl bg-slate-50 p-3"><div className="text-[11px] uppercase tracking-wide text-slate-400">Planned savings</div><div className="text-lg font-bold text-slate-800">{money(t.plannedCostSavings)}</div></div>
          <div className="rounded-xl bg-emerald-50 p-3"><div className="text-[11px] uppercase tracking-wide text-emerald-600">Realized (verified)</div><div className="text-lg font-bold text-emerald-700">{money(t.realizedCostSavings)}</div></div>
          <div className="rounded-xl bg-amber-50 p-3"><div className="text-[11px] uppercase tracking-wide text-amber-600">Reported, unverified</div><div className="text-lg font-bold text-amber-700">{money(t.reportedUnverifiedCostSavings)}</div></div>
          <div className="rounded-xl bg-slate-50 p-3"><div className="text-[11px] uppercase tracking-wide text-slate-400">Hours (planned / verified)</div><div className="text-lg font-bold text-slate-800">{num(t.plannedHours)} / {num(t.realizedHours)}</div></div>
        </div>
        <MetricsTable metrics={impl.metrics} actions={(m) => (
          <div className="flex justify-end gap-1">
            {m.actual != null && !m.verified && <button className="btn-ghost btn-sm text-emerald-700" title="Verify actual value" onClick={() => run(() => api.updateMetric(m._id, { verified: true }), 'Metric verified — now counts as realized')}><ShieldCheck size={13} /> Verify</button>}
            <button className="btn-ghost btn-sm" title="Edit" onClick={() => setEditing({ ...m })}><Pencil size={13} /></button>
            <button className="btn-ghost btn-sm" title="Delete" onClick={() => window.confirm(`Delete metric “${m.label}”?`) && run(() => api.deleteMetric(m._id), 'Metric deleted')}><Trash2 size={13} /></button>
          </div>
        )} />
        {est && (
          <div className="rounded-xl border border-dashed border-slate-200 p-3 text-xs text-slate-500">
            <b className="text-slate-600">Original AI estimate at evaluation (not a result):</b> cost savings {est.costSavings?.estimate || 'not quantified'}; time savings {est.timeSavings?.estimate || 'not quantified'}; ROI {est.roi?.value || 'insufficient data'}.
          </div>
        )}
        <div className="rounded-xl bg-gradient-to-br from-brand-50 to-glow-50 p-4 ring-1 ring-glow-100">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold text-slate-800"><Sparkles size={16} className="text-brand-600" /> AI impact analysis</div>
            <button className="btn-secondary btn-sm" onClick={analyse} disabled={busy}>{busy ? 'Analysing…' : analysis ? 'Re-run analysis' : 'Run analysis'}</button>
          </div>
          {analysis?.narrative ? (
            <div className="mt-3">
              <AIBadge provider={analysis.narrative.provider} model={analysis.narrative.model} fallbackReason={analysis.narrative.fallbackReason} />
              <p className="mt-2 font-medium text-slate-800">{analysis.narrative.headline}</p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-600">{(analysis.narrative.insights || []).map((i, k) => <li key={k}>{i}</li>)}</ul>
              <p className="mt-2 text-[11px] text-slate-400">{analysis.narrative.label || 'AI-generated insight (not a measured result)'} — uses only the recorded numbers above.</p>
            </div>
          ) : <p className="mt-2 text-sm text-slate-500">Summarises schedule health and planned-vs-realized results using only the recorded figures.</p>}
        </div>
      </div>
      {editing && <MetricForm initial={editing} onClose={() => setEditing(null)} onSave={save} />}
    </Card>
  );
}

export default function ImplementationDetail() {
  const ideaId = useQueryParam('id');
  const { data, loading, error, reload, setData } = useAsync(async () => {
    const [r, list] = await Promise.all([api.implementationByIdea(ideaId), api.implementations()]);
    return { impl: r.implementation, idea: r.idea || r.implementation?.idea, owners: list.owners };
  }, [ideaId]);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const { impl, idea, owners } = data;
  const onChange = (next) => setData({ ...data, impl: next, idea: next.idea });

  return (
    <>
      <Link href="/admin/implementation" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-glow-700"><ArrowLeft size={15} /> Implementation tracking</Link>
      <div className="mb-6 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2"><span className="font-mono text-sm text-slate-400">{idea.ideaId}</span><StatusBadge status={idea.status} />{impl && <ImplBadge status={impl.status} />}{impl && <ScheduleBadge status={impl.impact.scheduleStatus} />}</div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">{idea.title}</h1>
          <p className="text-sm text-slate-500">{idea.project?.name} · submitted by {idea.submittedBy?.name}{impl?.owner && <> · owner <b className="text-slate-700">{impl.owner.name}</b></>}</p>
        </div>
        <Link href={routes.idea('admin', idea._id)} className="btn-secondary"><ExternalLink size={15} /> Open idea</Link>
      </div>
      {!impl ? <CreatePlan idea={idea} owners={owners} onCreated={onChange} /> : (
        <div className="space-y-6">
          <Card className="p-5">
            <div className="grid gap-4 sm:grid-cols-4">
              <div><div className="text-xs text-slate-400">Progress</div><ProgressBar value={impl.progress} showLabel className="mt-2" tone={impl.status === 'completed' ? 'emerald' : 'brand'} /></div>
              <div><div className="text-xs text-slate-400">Start → target</div><div className="mt-1 font-semibold text-slate-800">{fmtDate(impl.startDate)} → {fmtDate(impl.targetDate)}</div></div>
              <div><div className="text-xs text-slate-400">Milestones</div><div className="mt-1 font-semibold text-slate-800">{impl.impact.milestoneProgress.completed}/{impl.impact.milestoneProgress.total} done{impl.impact.milestoneProgress.overdue > 0 && <span className="ml-1 text-rose-600">· {impl.impact.milestoneProgress.overdue} overdue</span>}</div></div>
              <div><div className="text-xs text-slate-400">Completed</div><div className="mt-1 font-semibold text-slate-800">{impl.completedDate ? fmtDate(impl.completedDate) : '—'}</div></div>
            </div>
          </Card>
          <div className="grid gap-6 xl:grid-cols-2">
            <PlanForm impl={impl} owners={owners} onSaved={onChange} />
            <Milestones impl={impl} onChange={onChange} />
          </div>
          <ImpactSection impl={impl} onChange={onChange} />
          <UpdatesAndBlockers impl={impl} onChange={onChange} />
        </div>
      )}
    </>
  );
}
