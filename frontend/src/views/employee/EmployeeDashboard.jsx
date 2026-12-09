'use client';
import { routes } from '../../lib/routes';
import Link from 'next/link';
import { Lightbulb, CheckCircle2, XCircle, Clock, PencilLine, Rocket, MessageSquare, Sparkles, Activity, ArrowRight, FolderKanban } from 'lucide-react';
import { api } from '../../services/api';
import { useAsync } from '../../hooks/useAsync';
import { useAuth } from '../../context/AuthContext';
import { Card, CardHeader, EmptyState, ErrorState, PageLoader, StatCard, StatusBadge } from '../../components/ui';
import { ProjectCard, TimelineFooter } from '../../components/projects';
import { timeAgo } from '../../utils/format';

export default function EmployeeDashboard() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useAsync(async () => {
    const [insights, projects] = await Promise.all([api.employeeInsights(), api.projects()]);
    return { insights, projects: projects.projects };
  }, []);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const { counts, recentActivity } = data.insights;
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <>
      <div className="relative mb-8 overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 via-brand-700 to-brand-800 p-6 text-white shadow-lift sm:p-8">
        <div className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full bg-glow-400/25 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 right-32 h-24 w-24 rounded-full bg-white/10" />
        <div className="relative flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="text-sm font-medium text-brand-200">{greet},</div>
            <h1 className="text-3xl font-extrabold tracking-tight">{user.name} 👋</h1>
            <div className="mt-1 text-sm text-brand-200">{user.title} · {user.department} department · {data.projects.length} assigned project{data.projects.length === 1 ? '' : 's'}</div>
          </div>
          <div className="flex items-center gap-2 rounded-2xl bg-white/15 px-4 py-3 text-sm backdrop-blur">
            <Sparkles size={16} className="text-glow-300" /> Average AI score on your ideas: <b className="text-lg">{counts.avgAiScore ?? '—'}</b>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4 xl:grid-cols-8">
        <StatCard label="Submitted" value={counts.total} icon={Lightbulb} to="/employee/ideas" />
        <StatCard label="Approved" value={counts.approved} icon={CheckCircle2} tone="emerald" />
        <StatCard label="Rejected" value={counts.rejected} icon={XCircle} tone="rose" />
        <StatCard label="Under review" value={counts.pending} icon={Clock} tone="amber" />
        <StatCard label="Needs revision" value={counts.needsRevision} icon={PencilLine} tone="amber" />
        <StatCard label="Implementing" value={counts.inImplementation} icon={Rocket} tone="violet" />
        <StatCard label="Implemented" value={counts.implemented} icon={Rocket} tone="sky" />
        <StatCard label="Reviews received" value={counts.totalReviews} icon={MessageSquare} tone="slate" />
      </div>

      <div className="mb-4 mt-10 flex items-end justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Your projects</h2>
          <p className="text-sm text-slate-500">Open a project to see insights, submit an idea, or follow your ideas.</p>
        </div>
      </div>
      {data.projects.length === 0 ? (
        <Card><EmptyState icon={FolderKanban} title="No projects assigned yet" message="Ask your administrator to add you to a project to start submitting ideas." /></Card>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {data.projects.map((p) => (
            <ProjectCard
              key={p._id}
              project={p}
              to={routes.employeeProject(p._id)}
              stats={[['Ideas', p.stats.total], ['Approved', p.stats.approved, 'text-emerald-600'], ['Pending', p.stats.pending, 'text-amber-600']]}
              footer={<TimelineFooter project={p} />}
            />
          ))}
        </div>
      )}

      <Card className="mt-10">
        <CardHeader title="Recent activity" subtitle="Latest changes on your ideas" icon={Activity} action={<Link href="/employee/ideas" className="text-sm font-semibold text-brand-600 hover:underline">All my ideas</Link>} />
        {recentActivity.length === 0 ? (
          <EmptyState title="No activity yet" message="Submit your first idea to see progress here." />
        ) : (
          <ul className="divide-y divide-slate-50">
            {recentActivity.slice(0, 8).map((a) => (
              <li key={a._id}>
                <Link href={routes.idea('employee', a.ideaRef)} className="flex items-center gap-4 px-5 py-3 transition hover:bg-slate-50">
                  <StatusBadge status={a.to} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-slate-800"><span className="font-mono text-xs text-slate-400">{a.ideaId}</span> {a.title}</div>
                    <div className="truncate text-xs text-slate-500">{a.note} · {a.by}</div>
                  </div>
                  <span className="shrink-0 text-xs text-slate-400">{timeAgo(a.at)}</span>
                  <ArrowRight size={14} className="text-slate-300" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
