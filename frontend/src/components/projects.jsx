import { Link } from 'react-router-dom';
import { ArrowUpRight, FolderKanban, Globe, Users } from 'lucide-react';
import { ProgressBar, cx } from './ui';

const ACCENTS = {
  indigo: 'from-brand-600 to-[#6b5450]', violet: 'from-brand-700 to-[#9a5b22]', blue: 'from-brand-600 to-[#46606b]', sky: 'from-brand-600 to-[#4e6b5c]',
  amber: 'from-glow-600 to-brand-700',
};

/** Large project card. `stats` is a list of [label, value, tone?]. */
export function ProjectCard({ project, to, stats, footer }) {
  const accent = ACCENTS[project.color] || ACCENTS.indigo;
  return (
    <Link to={to} className="card group relative flex flex-col overflow-hidden transition hover:-translate-y-1 hover:shadow-lift">
      <div className={cx('relative h-24 bg-gradient-to-br p-5 text-white', accent)}>
        <div className="pointer-events-none absolute -right-6 -top-6 h-28 w-28 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute right-10 top-12 h-16 w-16 rounded-full bg-white/10" />
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-1.5">
            <span className="rounded-lg bg-white/20 px-2 py-0.5 font-mono text-[11px] font-semibold backdrop-blur">{project.code}</span>
            {project.organizationWide && <span className="rounded-lg bg-white/25 px-2 py-0.5 text-[11px] font-semibold backdrop-blur">All employees · Mandatory</span>}
          </div>
          <ArrowUpRight size={18} className="opacity-70 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
        </div>
        <div className="mt-3 flex items-center gap-2 text-xs text-white/80"><FolderKanban size={13} /> {project.department}</div>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-lg font-bold text-slate-900 group-hover:text-brand-700">{project.name}</h3>
        <p className="mt-1 line-clamp-2 text-sm text-slate-500">{project.description}</p>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {stats.map(([label, value, tone]) => (
            <div key={label} className="rounded-xl bg-slate-50 px-2.5 py-2 text-center">
              <div className={cx('text-lg font-bold', tone || 'text-slate-900')}>{value ?? 0}</div>
              <div className="text-[10px] font-medium uppercase tracking-wide text-slate-400">{label}</div>
            </div>
          ))}
        </div>
        <div className="mt-auto pt-4">{footer}</div>
      </div>
    </Link>
  );
}

export function TimelineFooter({ project }) {
  if (project.organizationWide) {
    return (
      <div>
        <div className="flex items-center gap-1.5 text-xs font-medium text-glow-700"><Globe size={13} /> Company-wide · open to every employee</div>
        <div className="mt-2 flex items-center gap-1 text-xs text-slate-400"><Users size={12} /> {project.employees?.length || 0} contributors · {project.reviewers?.length || 0} reviewers</div>
      </div>
    );
  }
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs text-slate-500">
        <span>Project timeline</span>
        <span className="font-semibold text-slate-700">{project.timelinePct ?? 0}%</span>
      </div>
      <ProgressBar value={project.timelinePct} />
      <div className="mt-2 flex items-center gap-1 text-xs text-slate-400"><Users size={12} /> {project.employees?.length || 0} contributors · {project.reviewers?.length || 0} reviewers</div>
    </div>
  );
}
