export const STATUS = {
  draft: { label: 'Draft', cls: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400', color: '#94a3b8' },
  submitted: { label: 'Submitted', cls: 'bg-sky-50 text-sky-700', dot: 'bg-sky-500', color: '#0ea5e9' },
  under_review: { label: 'Under Review', cls: 'bg-amber-50 text-amber-700', dot: 'bg-amber-500', color: '#f59e0b' },
  approved: { label: 'Approved', cls: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500', color: '#10b981' },
  rejected: { label: 'Rejected', cls: 'bg-rose-50 text-rose-700', dot: 'bg-rose-500', color: '#f43f5e' },
  needs_revision: { label: 'Needs Revision', cls: 'bg-orange-50 text-orange-700', dot: 'bg-orange-500', color: '#f97316' },
  parked: { label: 'Parked', cls: 'bg-slate-100 text-slate-700', dot: 'bg-slate-500', color: '#64748b' },
  in_implementation: { label: 'In Implementation', cls: 'bg-violet-50 text-violet-700', dot: 'bg-violet-500', color: '#8b5cf6' },
  implemented: { label: 'Implemented', cls: 'bg-indigo-50 text-indigo-700', dot: 'bg-indigo-600', color: '#4f46e5' },
};

export const IMPL_STATUS = {
  not_started: { label: 'Not Started', cls: 'bg-slate-100 text-slate-600' },
  planning: { label: 'Planning', cls: 'bg-sky-50 text-sky-700' },
  in_progress: { label: 'In Progress', cls: 'bg-violet-50 text-violet-700' },
  on_hold: { label: 'On Hold', cls: 'bg-amber-50 text-amber-700' },
  completed: { label: 'Completed', cls: 'bg-emerald-50 text-emerald-700' },
  cancelled: { label: 'Cancelled', cls: 'bg-rose-50 text-rose-700' },
};

export const MILESTONE_STATUS = {
  pending: { label: 'Pending', cls: 'bg-slate-100 text-slate-600' },
  in_progress: { label: 'In Progress', cls: 'bg-violet-50 text-violet-700' },
  completed: { label: 'Completed', cls: 'bg-emerald-50 text-emerald-700' },
  delayed: { label: 'Delayed', cls: 'bg-rose-50 text-rose-700' },
};

export const RELATIONSHIP = {
  exact_duplicate: { label: 'Exact duplicate', cls: 'bg-rose-50 text-rose-700 ring-rose-200' },
  strong_overlap: { label: 'Strong overlap', cls: 'bg-orange-50 text-orange-700 ring-orange-200' },
  partial_overlap: { label: 'Partial overlap', cls: 'bg-amber-50 text-amber-700 ring-amber-200' },
  complementary: { label: 'Complementary', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  unique: { label: 'Unique', cls: 'bg-slate-50 text-slate-600 ring-slate-200' },
};

export const REVIEW_ACTION = {
  move_to_under_review: { label: 'Moved to Under Review', short: 'Under Review' },
  approve: { label: 'Approved', short: 'Approve' },
  reject: { label: 'Rejected', short: 'Reject' },
  request_revision: { label: 'Revision Requested', short: 'Request Revision' },
  park: { label: 'Parked', short: 'Park' },
};

export const CRITERIA = [
  { key: 'businessImpact', label: 'Business Impact', weight: 25 },
  { key: 'technicalFeasibility', label: 'Technical Feasibility', weight: 25 },
  { key: 'costEffort', label: 'Cost & Effort', weight: 20, hint: 'Higher = lower cost/effort' },
  { key: 'strategicAlignment', label: 'Strategic Alignment', weight: 15 },
  { key: 'innovation', label: 'Innovation & Originality', weight: 15 },
];

export const METRIC_KEYS = [
  { key: 'cost_savings', label: 'Cost savings', unit: 'USD/yr' },
  { key: 'hours_saved', label: 'Hours saved', unit: 'hours/yr' },
  { key: 'productivity', label: 'Productivity improvement', unit: '%' },
  { key: 'error_reduction', label: 'Reduction in errors', unit: '%' },
  { key: 'efficiency', label: 'Process efficiency', unit: '%' },
  { key: 'roi', label: 'ROI', unit: '%' },
  { key: 'custom', label: 'Custom metric', unit: '' },
];

export const DEPARTMENTS = ['QA', 'Dev', 'DevOps', 'DBA', 'PMO', 'Admin', 'Product', 'Security', 'HR', 'Finance', 'Engineering', 'Data Platform', 'Operations', 'Innovation Office', 'Customer Success'];

export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—');
export const fmtDateTime = (d) => (d ? new Date(d).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');
export const toInputDate = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');
export const money = (n) => (n == null ? '—' : `$${Math.round(n).toLocaleString('en-US')}`);
export const num = (n) => (n == null ? '—' : Math.round(n).toLocaleString('en-US'));

export function timeAgo(d) {
  if (!d) return '';
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 60) return 'just now';
  const units = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]];
  for (const [u, sec] of units) {
    const v = Math.floor(s / sec);
    if (v >= 1) return `${v} ${u}${v > 1 ? 's' : ''} ago`;
  }
  return 'just now';
}

export const turnaround = (h) => (h == null ? '—' : h < 48 ? `${h}h` : `${Math.round(h / 24)} days`);

export const scoreTone = (s) => (s == null ? 'text-slate-400' : s >= 75 ? 'text-emerald-600' : s >= 60 ? 'text-brand-600' : s >= 45 ? 'text-amber-600' : 'text-rose-600');
export const scoreStroke = (s) => (s == null ? '#cbd5e1' : s >= 75 ? '#10b981' : s >= 60 ? '#6366f1' : s >= 45 ? '#f59e0b' : '#f43f5e');

export const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();

export function downloadCSV(filename, rows) {
  if (!rows.length) return;
  const cols = Object.keys(rows[0]);
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
