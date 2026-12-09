'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { routes } from '../../lib/routes';
import toast from 'react-hot-toast';
import {
  Sparkles, Bot, Copy, CheckCircle2, Circle, Wand2, GitMerge, Link2, Eye, Send, Save, RefreshCw, AlertCircle, ShieldAlert, Target, Layers, TrendingUp, Paperclip, Info, X,
} from 'lucide-react';
import { api, errorText } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useDebounced } from '../../hooks/useAsync';
import { AIBadge, BulletList, Card, Field, Modal, PageLoader, ProgressBar, RelationBadge, SectionTitle, Spinner, StatusBadge, cx } from '../../components/ui';
import { DEPARTMENTS } from '../../utils/format';

const EMPTY = { title: '', department: '', problemStatement: '', proposedSolution: '', expectedImpact: '', estimatedCost: '', expectedTimeSavings: '', supportingExplanation: '' };

export default function CreateIdea({ project, editId }) {
  const { user } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState({ ...EMPTY, department: user.department });
  const [editing, setEditing] = useState(null); // existing idea when editing a draft / revision
  const [loadingEdit, setLoadingEdit] = useState(Boolean(editId));
  const [responseNote, setResponseNote] = useState('');
  const [quality, setQuality] = useState(null);
  const [dups, setDups] = useState({ loading: false, data: null });
  const [sug, setSug] = useState({ loading: false, data: null });
  const [linkTo, setLinkTo] = useState([]);
  const [mergeWith, setMergeWith] = useState([]);
  const [dismissed, setDismissed] = useState([]);
  const [viewing, setViewing] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState({});
  const sugReq = useRef(0);

  useEffect(() => {
    if (!editId) return;
    setLoadingEdit(true);
    api.idea(editId).then((d) => {
      const i = d.idea;
      setEditing({ ...i, lastRevision: [...d.reviews].reverse().find((r) => r.action === 'request_revision') });
      setForm({
        title: i.title || '', department: i.department || user.department, problemStatement: i.problemStatement || '', proposedSolution: i.proposedSolution || '',
        expectedImpact: i.expectedImpact || '', estimatedCost: i.estimatedCost ?? '', expectedTimeSavings: i.expectedTimeSavings || '', supportingExplanation: i.supportingExplanation || '',
      });
    }).catch((e) => toast.error(errorText(e))).finally(() => setLoadingEdit(false));
  }, [editId, user.department]);

  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: undefined })); };
  const debounced = useDebounced(form, 1100);
  const slowDebounced = useDebounced(form, 2600);
  const textLen = (debounced.title + debounced.problemStatement + debounced.proposedSolution).trim().length;

  // Live quality check + duplicate detection
  useEffect(() => {
    if (textLen < 12) { setQuality(null); setDups({ loading: false, data: null }); return; }
    api.aiQuality(debounced).then((r) => setQuality(r.result)).catch(() => {});
    setDups((d) => ({ ...d, loading: true }));
    api.aiDuplicates({ ...debounced, excludeIdeaId: editing?._id })
      .then((r) => setDups({ loading: false, data: r.result }))
      .catch((e) => setDups({ loading: false, data: null, error: errorText(e) }));
  }, [debounced, textLen, editing?._id]);

  const runSuggestions = async (draft = form) => {
    const id = ++sugReq.current;
    setSug((s) => ({ ...s, loading: true }));
    try {
      const related = (dups.data?.matches || []).map(({ ideaId, title, similarityPct, relationship, combinationSuggestion }) => ({ ideaId, title, similarityPct, relationship, combinationSuggestion }));
      const r = await api.aiSuggestions({ ...draft, related });
      if (id === sugReq.current) setSug({ loading: false, data: r });
    } catch (e) {
      if (id === sugReq.current) setSug({ loading: false, data: null, error: errorText(e) });
    }
  };
  // Live improvement suggestions once there is enough to work with
  useEffect(() => {
    if ((slowDebounced.problemStatement + slowDebounced.proposedSolution).trim().length >= 30) runSuggestions(slowDebounced);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slowDebounced]);

  const matches = useMemo(() => (dups.data?.matches || []).filter((m) => !dismissed.includes(m.ideaRef)), [dups.data, dismissed]);

  const apply = (field, text) => {
    setForm((f) => ({ ...f, [field]: text }));
    toast.success('Suggestion applied — edit it to fit your context');
  };

  const validate = (submit) => {
    const e = {};
    if (form.title.trim().length < 5) e.title = 'Give your idea a title (at least 5 characters)';
    if (!form.department) e.department = 'Select a department';
    if (submit) {
      if (form.problemStatement.trim().length < 15) e.problemStatement = 'Describe the problem (at least 15 characters)';
      if (form.proposedSolution.trim().length < 15) e.proposedSolution = 'Describe your solution (at least 15 characters)';
      if (form.expectedImpact.trim().length < 5) e.expectedImpact = 'Describe the expected impact';
      if (form.estimatedCost !== '' && (isNaN(Number(form.estimatedCost)) || Number(form.estimatedCost) < 0)) e.estimatedCost = 'Enter a positive number';
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const save = async (submit) => {
    if (!validate(submit)) { toast.error('Please complete the highlighted fields'); return; }
    setSubmitting(submit ? 'submit' : 'draft');
    const body = { ...form, project: project._id, estimatedCost: form.estimatedCost === '' ? null : Number(form.estimatedCost), submit };
    try {
      let idea;
      if (editing) {
        const r = await api.updateIdea(editing._id, { ...body, responseNote: responseNote.trim() || undefined });
        idea = r.idea;
        if (submit) {
          for (const id of linkTo) await api.linkIdea(idea._id, id).catch(() => {});
          for (const id of mergeWith) await api.proposeMerge(idea._id, id, 'Proposed while revising').catch(() => {});
        }
      } else {
        const r = await api.createIdea({ ...body, linkTo, mergeWith, mergeNote: 'Proposed by submitter from the AI assistant' });
        idea = r.idea;
      }
      if (submit) {
        toast.success(`${idea.ideaId} submitted — AI evaluation complete`);
        router.push(routes.idea('employee', idea._id));
      } else {
        toast.success(`Draft ${idea.ideaId} saved`);
        if (!editing) router.replace(routes.employeeProject(project._id, { tab: 'create', edit: idea._id }));
      }
    } catch (e) {
      if (e.details) setErrors(e.details);
      toast.error(errorText(e));
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingEdit) return <PageLoader label="Loading your idea…" />;
  const isRevision = editing?.status === 'needs_revision';

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_440px]">
      <div className="space-y-6">
        {isRevision && editing.lastRevision && (
          <div className="rounded-2xl bg-orange-50 p-4 ring-1 ring-orange-100">
            <div className="flex items-center gap-2 font-semibold text-orange-800"><AlertCircle size={16} /> Revision requested by {editing.lastRevision.reviewerName}</div>
            {editing.lastRevision.comments && <p className="mt-1 text-sm text-orange-900/80">{editing.lastRevision.comments}</p>}
            <div className="mt-2"><BulletList items={editing.lastRevision.revisionItems} tone="amber" /></div>
          </div>
        )}
        <Card className="p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900">{editing ? (isRevision ? `Revise ${editing.ideaId}` : `Continue draft ${editing.ideaId}`) : 'Submit a new idea'}</h2>
              <p className="text-sm text-slate-500">The AI assistant analyses your idea as you type. Its feedback is advisory.</p>
            </div>
            {editing && <StatusBadge status={editing.status} />}
          </div>
          <div className="grid gap-5 md:grid-cols-2">
            <Field label="Idea title" required error={errors.title} className="md:col-span-2">
              <input className="input text-base font-medium" placeholder="e.g. Automated staging environment booking" value={form.title} onChange={set('title')} maxLength={160} />
            </Field>
            <Field label="Department" required error={errors.department}>
              <select className="input" value={form.department} onChange={set('department')}>
                <option value="">Select…</option>
                {[...new Set([user.department, ...DEPARTMENTS])].map((d) => <option key={d}>{d}</option>)}
              </select>
            </Field>
            <Field label="Project">
              <input className="input" value={`${project.name} (${project.code})`} disabled />
            </Field>
            <Field label="Problem statement" required error={errors.problemStatement} hint="Who is affected, what goes wrong today, and how often?" className="md:col-span-2">
              <textarea className="input min-h-[110px]" value={form.problemStatement} onChange={set('problemStatement')} placeholder="Describe the problem you want to solve…" />
            </Field>
            <Field label="Proposed solution" required error={errors.proposedSolution} hint="How would it work? Main components, tools or process changes." className="md:col-span-2">
              <textarea className="input min-h-[110px]" value={form.proposedSolution} onChange={set('proposedSolution')} placeholder="Describe your solution…" />
            </Field>
            <Field label="Expected business impact" required error={errors.expectedImpact} hint="Quantify where you can — hours saved, errors avoided, cost reduced." className="md:col-span-2">
              <textarea className="input min-h-[80px]" value={form.expectedImpact} onChange={set('expectedImpact')} placeholder="e.g. Saves ~5 hours per week across four squads" />
            </Field>
            <Field label="Estimated cost (USD, optional)" error={errors.estimatedCost}>
              <input className="input" inputMode="decimal" value={form.estimatedCost} onChange={set('estimatedCost')} placeholder="e.g. 5000" />
            </Field>
            <Field label="Expected time savings">
              <input className="input" value={form.expectedTimeSavings} onChange={set('expectedTimeSavings')} placeholder="e.g. 5 hours per week" />
            </Field>
            <Field label="Supporting explanation" className="md:col-span-2">
              <textarea className="input min-h-[80px]" value={form.supportingExplanation} onChange={set('supportingExplanation')} placeholder="Context, data, links to evidence, prior attempts…" />
            </Field>
            <div className="md:col-span-2">
              <span className="label">Attachments</span>
              <div className="flex items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-sm text-slate-400">
                <Paperclip size={16} /> File attachments are coming soon (the data model already supports them).
              </div>
            </div>
            {isRevision && (
              <Field label="Response to reviewer" hint="Explain what you changed — posted to the discussion thread." className="md:col-span-2">
                <textarea className="input min-h-[70px]" value={responseNote} onChange={(e) => setResponseNote(e.target.value)} placeholder="e.g. Added runner cost estimates and a pilot scope…" />
              </Field>
            )}
          </div>
          {(linkTo.length > 0 || mergeWith.length > 0) && (
            <div className="mt-5 rounded-xl bg-glow-50 px-4 py-3 text-sm text-glow-800">
              On submit: {linkTo.length > 0 && <>link to <b>{linkTo.map((id) => matches.find((m) => m.ideaRef === id)?.ideaId || 'idea').join(', ')}</b></>}
              {linkTo.length > 0 && mergeWith.length > 0 && ' · '}
              {mergeWith.length > 0 && <>propose merging with <b>{mergeWith.map((id) => matches.find((m) => m.ideaRef === id)?.ideaId || 'idea').join(', ')}</b> (reviewers decide)</>}
            </div>
          )}
          <div className="mt-6 flex flex-col-reverse gap-2 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
            {!isRevision && <button className="btn-secondary" onClick={() => save(false)} disabled={!!submitting}><Save size={16} /> {submitting === 'draft' ? 'Saving…' : 'Save draft'}</button>}
            <button className="btn-primary px-6" onClick={() => save(true)} disabled={!!submitting}>
              {submitting === 'submit' ? <><Spinner size={16} className="text-white" /> Running AI evaluation…</> : <><Send size={16} /> {isRevision ? 'Resubmit idea' : 'Submit idea'}</>}
            </button>
          </div>
        </Card>
      </div>

      {/* ───────── AI assistant ───────── */}
      <div className="xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto scrollbar-thin space-y-4 pb-4">
        <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-brand-600 via-brand-700 to-brand-800 p-4 text-white shadow-lift">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-gradient-to-br from-glow-300 to-glow-500 p-2 text-brand-800 shadow-glow"><Bot size={18} /></div>
            <div className="min-w-0 flex-1">
              <div className="font-semibold">AI Assistant</div>
              <div className="text-xs text-brand-200">Live idea analysis · advisory only</div>
            </div>
            {(dups.loading || sug.loading) && <Spinner size={16} className="text-glow-200" />}
          </div>
        </div>

        {textLen < 12 && (
          <Card className="p-5 text-center text-sm text-slate-500">
            <Sparkles className="mx-auto mb-2 text-brand-400" />
            Start typing a title and problem statement. I'll check for similar ideas, missing information, and suggest improvements.
          </Card>
        )}

        {quality && (
          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <SectionTitle className="mb-0" icon={CheckCircle2}>Idea quality check</SectionTitle>
              <span className="text-sm font-bold text-slate-900">{quality.score}%</span>
            </div>
            <ProgressBar value={quality.score} tone={quality.score >= 80 ? 'emerald' : quality.score >= 50 ? 'brand' : 'amber'} />
            <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5">
              {quality.checks.map((c) => (
                <li key={c.key} className={cx('flex items-center gap-1.5 text-xs', c.passed ? 'text-slate-600' : 'text-slate-400')}>
                  {c.passed ? <CheckCircle2 size={13} className="text-emerald-500" /> : <Circle size={13} />} {c.label}
                </li>
              ))}
            </ul>
            {quality.issues.length > 0 && (
              <div className="mt-3 space-y-2">
                {quality.issues.slice(0, 3).map((i) => (
                  <div key={i.label} className={cx('rounded-xl px-3 py-2 text-xs', i.severity === 'missing' ? 'bg-amber-50 text-amber-800' : 'bg-sky-50 text-sky-800')}>
                    <b>{i.label}:</b> {i.message}
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}

        {textLen >= 12 && (
          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <SectionTitle className="mb-0" icon={Copy}>Duplicate & overlap detection</SectionTitle>
              {dups.data?.method && <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{dups.data.method === 'embedding' ? dups.data.model : 'local similarity'}</span>}
            </div>
            {dups.loading && !dups.data && <div className="flex items-center gap-2 text-sm text-slate-500"><Spinner size={14} /> Comparing with existing ideas…</div>}
            {dups.error && <div className="text-sm text-rose-600">{dups.error}</div>}
            {dups.data && matches.length === 0 && (
              <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800"><CheckCircle2 size={15} /> No similar ideas found — looks original.</div>
            )}
            <div className="space-y-3">
              {matches.map((m) => (
                <div key={m.ideaRef} className="rounded-xl p-3 ring-1 ring-slate-200">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5"><span className="font-mono text-[11px] text-slate-400">{m.ideaId}</span><RelationBadge relationship={m.relationship} /></div>
                      <div className="mt-0.5 text-sm font-semibold text-slate-800">{m.title}</div>
                      <div className="text-[11px] text-slate-400">{m.project?.name} · {m.department}</div>
                    </div>
                    <div className="text-right"><div className="text-lg font-bold text-slate-900">{m.similarityPct}%</div><div className="text-[10px] text-slate-400">similar</div></div>
                  </div>
                  {m.explanation && <p className="mt-2 text-xs leading-relaxed text-slate-600"><b>Why:</b> {m.explanation}</p>}
                  {m.alreadyCovered?.length > 0 && <div className="mt-2"><div className="text-[11px] font-semibold text-slate-500">Already covered</div><BulletList items={m.alreadyCovered.slice(0, 3)} /></div>}
                  {m.additionalValue?.length > 0 && <div className="mt-2"><div className="text-[11px] font-semibold text-slate-500">Value you could add</div><BulletList items={m.additionalValue.slice(0, 3)} tone="emerald" /></div>}
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <button className="btn-secondary btn-sm" onClick={() => setViewing(m)}><Eye size={12} /> View</button>
                    <button className={cx('btn-sm btn', linkTo.includes(m.ideaRef) ? 'bg-brand-600 text-white' : 'btn-secondary')} onClick={() => setLinkTo((l) => (l.includes(m.ideaRef) ? l.filter((x) => x !== m.ideaRef) : [...l, m.ideaRef]))}><Link2 size={12} /> {linkTo.includes(m.ideaRef) ? 'Linked' : 'Link'}</button>
                    <button className={cx('btn-sm btn', mergeWith.includes(m.ideaRef) ? 'bg-brand-600 text-white' : 'btn-secondary')} onClick={() => setMergeWith((l) => (l.includes(m.ideaRef) ? l.filter((x) => x !== m.ideaRef) : [...l, m.ideaRef]))}><GitMerge size={12} /> {mergeWith.includes(m.ideaRef) ? 'Merge proposed' : 'Propose merge'}</button>
                    <button className="btn-ghost btn-sm" onClick={() => setDismissed((d) => [...d, m.ideaRef])}><X size={12} /> Continue with new idea</button>
                  </div>
                </div>
              ))}
            </div>
            {matches.length > 0 && <p className="mt-3 flex items-start gap-1.5 text-[11px] text-slate-400"><Info size={12} className="mt-px shrink-0" /> Similarity is a signal, not a verdict — similar ideas are never rejected automatically.</p>}
          </Card>
        )}

        {(sug.data || sug.loading) && (
          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <SectionTitle className="mb-0" icon={Wand2}>Improvement suggestions</SectionTitle>
              <div className="flex items-center gap-2">
                {sug.data && <AIBadge provider={sug.data.provider} model={sug.data.model} fallbackReason={sug.data.fallbackReason} />}
                <button className="btn-ghost btn-sm" onClick={() => runSuggestions()} disabled={sug.loading} title="Refresh suggestions"><RefreshCw size={13} className={sug.loading ? 'animate-spin' : ''} /></button>
              </div>
            </div>
            {sug.loading && !sug.data && <div className="flex items-center gap-2 text-sm text-slate-500"><Spinner size={14} /> Thinking about your idea…</div>}
            {sug.data && (() => {
              const s = sug.data.data;
              return (
                <div className="space-y-4">
                  {[['problemStatement', 'Problem statement'], ['proposedSolution', 'Proposed solution'], ['expectedImpact', 'Expected impact']].map(([k, label]) => s[k] && (
                    <div key={k} className="rounded-xl bg-slate-50 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-semibold text-slate-700">{label}</div>
                        {s[k].improvedText && <button className="btn-sm btn bg-brand-600 text-white hover:bg-brand-700" onClick={() => apply(k, s[k].improvedText)}><Wand2 size={12} /> Apply</button>}
                      </div>
                      <div className="mt-1 text-xs text-slate-500">{s[k].assessment} {s[k].suggestion}</div>
                      {s[k].improvedText && <div className="mt-2 rounded-lg bg-white p-2 text-xs italic leading-relaxed text-slate-600 ring-1 ring-slate-200">“{s[k].improvedText}”</div>}
                    </div>
                  ))}
                  <div><SectionTitle icon={Target}>Suggested MVP</SectionTitle><p className="text-sm text-slate-700">{s.mvp}</p></div>
                  <div><SectionTitle icon={Layers}>Reduce complexity</SectionTitle><BulletList items={s.complexityReduction} tone="brand" /></div>
                  <div><SectionTitle icon={ShieldAlert}>Risks & edge cases</SectionTitle><BulletList items={s.risks} tone="rose" /></div>
                  <div><SectionTitle>Required resources</SectionTitle><BulletList items={s.resources} /></div>
                  <div><SectionTitle icon={TrendingUp}>Success metrics</SectionTitle><BulletList items={s.successMetrics} tone="emerald" /></div>
                  <div><SectionTitle>Measurable business outcomes</SectionTitle><BulletList items={s.businessOutcomes} tone="emerald" /></div>
                  {s.mergeOpportunities?.length > 0 && <div><SectionTitle icon={GitMerge}>Merge opportunities</SectionTitle><BulletList items={s.mergeOpportunities} tone="amber" /></div>}
                </div>
              );
            })()}
          </Card>
        )}
      </div>

      <Modal open={!!viewing} onClose={() => setViewing(null)} title={viewing ? `${viewing.ideaId} · ${viewing.title}` : ''} subtitle={viewing ? `${viewing.project?.name || ''} · ${viewing.department} · submitted by ${viewing.submittedBy || '—'}` : ''} size="lg"
        footer={<button className="btn-secondary" onClick={() => setViewing(null)}>Close</button>}>
        {viewing && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2"><StatusBadge status={viewing.status} /><RelationBadge relationship={viewing.relationship} /><span className="text-sm text-slate-500">{viewing.similarityPct}% similarity signal</span></div>
            {[['Problem statement', viewing.summary.problemStatement], ['Proposed solution', viewing.summary.proposedSolution], ['Expected impact', viewing.summary.expectedImpact]].map(([k, v]) => v && <div key={k}><SectionTitle>{k}</SectionTitle><p className="text-sm text-slate-700">{v}</p></div>)}
            {viewing.combinationSuggestion && <div className="rounded-xl bg-glow-50 p-3 text-sm text-glow-800"><GitMerge size={14} className="mr-1 inline" /> {viewing.combinationSuggestion}</div>}
          </div>
        )}
      </Modal>
    </div>
  );
}
