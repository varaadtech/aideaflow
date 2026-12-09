'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { routes, samePath, toAppHref } from '../lib/routes';
import {
  LayoutDashboard, FolderKanban, Bell, LogOut, Menu, X, Lightbulb, ClipboardCheck, History, BarChart3, Building2, Users, UserCog,
  Rocket, TrendingUp, FileBarChart, Search, ChevronDown, CheckCheck, FlaskConical, Sparkles, ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Logo } from '../components/brand';
import { api } from '../services/api';
import { Avatar, cx } from '../components/ui';
import { timeAgo, STATUS } from '../utils/format';

const NAV = {
  employee: [
    { to: '/employee/', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/employee/ideas/', label: 'My Ideas', icon: Lightbulb },
    { to: '/employee/notifications/', label: 'Notifications', icon: Bell },
  ],
  reviewer: [
    { to: '/reviewer/', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/reviewer/projects/', label: 'Assigned Projects', icon: FolderKanban },
    { to: '/reviewer/queue/', label: 'Review Queue', icon: ClipboardCheck },
    { to: '/reviewer/history/', label: 'Review History', icon: History },
    { to: '/reviewer/insights/', label: 'Reviewer Insights', icon: BarChart3 },
    { to: '/reviewer/notifications/', label: 'Notifications', icon: Bell },
  ],
  admin: [
    { to: '/admin/', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/admin/ideas/', label: 'Organization Ideas', icon: Lightbulb },
    { to: '/admin/projects/', label: 'Projects', icon: Building2 },
    { to: '/admin/users/', label: 'Users', icon: Users },
    { to: '/admin/assignments/', label: 'Reviewer Assignment', icon: UserCog },
    { to: '/admin/implementation/', label: 'Implementation', icon: Rocket },
    { to: '/admin/impact/', label: 'Impact Dashboard', icon: TrendingUp },
    { to: '/admin/reports/', label: 'Reports & Audit', icon: FileBarChart },
    { to: '/admin/notifications/', label: 'Notifications', icon: Bell },
  ],
};

const ROLE_LABEL = { employee: 'Employee Portal', reviewer: 'Reviewer Portal', admin: 'Admin Portal' };

/** NavLink-style matching: `end` items match exactly, others also match sub-paths. NAV paths end in "/". */
const isNavActive = (pathname, it) => samePath(pathname, it.to) || (!it.end && pathname.startsWith(it.to));

export { Logo };

function useOutside(ref, cb) {
  useEffect(() => {
    const h = (e) => ref.current && !ref.current.contains(e.target) && cb();
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [ref, cb]);
}

function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState({ notifications: [], unreadCount: 0 });
  const ref = useRef();
  const router = useRouter();
  const { user } = useAuth();
  const pathname = usePathname();
  useOutside(ref, () => setOpen(false));
  const load = () => api.notifications({ limit: 8 }).then(setData).catch(() => {});
  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [pathname]);
  const openOne = async (n) => {
    setOpen(false);
    if (!n.read) await api.readNotification(n._id).catch(() => {});
    load();
    if (n.link) router.push(toAppHref(n.link));
  };
  return (
    <div className="relative" ref={ref}>
      <button className="relative rounded-xl p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800" onClick={() => setOpen((o) => !o)} aria-label="Notifications">
        <Bell size={20} />
        {data.unreadCount > 0 && <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">{data.unreadCount > 9 ? '9+' : data.unreadCount}</span>}
      </button>
      {open && (
        <div className="card absolute right-0 z-40 mt-2 w-[22rem] max-w-[calc(100vw-2rem)] animate-fade-in overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div className="font-semibold text-slate-900">Notifications</div>
            <button className="text-xs font-semibold text-brand-600 hover:underline" onClick={() => api.readAllNotifications().then(load)}>Mark all read</button>
          </div>
          <div className="scrollbar-thin max-h-96 overflow-y-auto">
            {data.notifications.length === 0 && <div className="px-4 py-8 text-center text-sm text-slate-500">You're all caught up ✨</div>}
            {data.notifications.map((n) => (
              <button key={n._id} onClick={() => openOne(n)} className={cx('flex w-full gap-3 border-b border-slate-50 px-4 py-3 text-left transition hover:bg-slate-50', !n.read && 'bg-brand-50/40')}>
                <span className={cx('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.read ? 'bg-slate-200' : 'bg-brand-500')} />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-800">{n.title}</span>
                  <span className="mt-0.5 block line-clamp-2 text-xs text-slate-500">{n.message}</span>
                  <span className="mt-1 block text-[11px] text-slate-400">{timeAgo(n.createdAt)}</span>
                </span>
              </button>
            ))}
          </div>
          <Link href={routes.notifications(user.role)} onClick={() => setOpen(false)} className="block bg-slate-50 py-2.5 text-center text-xs font-semibold text-brand-600 hover:bg-slate-100">View all notifications</Link>
        </div>
      )}
    </div>
  );
}

function GlobalSearch() {
  const [q, setQ] = useState('');
  const [res, setRes] = useState([]);
  const [open, setOpen] = useState(false);
  const ref = useRef();
  const router = useRouter();
  const { user } = useAuth();
  useOutside(ref, () => setOpen(false));
  useEffect(() => {
    if (q.trim().length < 2) { setRes([]); return undefined; }
    const t = setTimeout(() => api.searchIdeas(q).then((r) => { setRes(r.ideas); setOpen(true); }).catch(() => {}), 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div className="relative hidden w-full max-w-md md:block" ref={ref}>
      <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
      <input className="input bg-slate-50 py-2 pl-9" placeholder="Search ideas by title or ID…" value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => res.length && setOpen(true)} />
      {open && res.length > 0 && (
        <div className="card absolute z-40 mt-2 w-full overflow-hidden">
          {res.map((i) => (
            <button key={i._id} className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-slate-50" onClick={() => { setOpen(false); setQ(''); router.push(routes.idea(user.role, i._id)); }}>
              <span className="font-mono text-xs text-slate-400">{i.ideaId}</span>
              <span className="truncate font-medium text-slate-800">{i.title}</span>
              <span className={cx('ml-auto h-2 w-2 shrink-0 rounded-full', STATUS[i.status]?.dot)} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function ProfileMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef();
  const router = useRouter();
  useOutside(ref, () => setOpen(false));
  return (
    <div className="relative" ref={ref}>
      <button className="flex items-center gap-2 rounded-xl p-1 pr-2 transition hover:bg-slate-100" onClick={() => setOpen((o) => !o)}>
        <Avatar name={user.name} size="sm" />
        <span className="hidden text-left leading-tight sm:block">
          <span className="block text-sm font-semibold text-slate-800">{user.name}</span>
          <span className="block text-[11px] capitalize text-slate-500">{user.role} · {user.department}</span>
        </span>
        <ChevronDown size={14} className="text-slate-400" />
      </button>
      {open && (
        <div className="card absolute right-0 z-40 mt-2 w-60 animate-fade-in overflow-hidden py-1">
          <div className="border-b border-slate-100 px-4 py-3">
            <div className="text-sm font-semibold text-slate-900">{user.name}</div>
            <div className="truncate text-xs text-slate-500">{user.email}</div>
            <div className="mt-1 text-xs text-slate-500">{user.title}</div>
          </div>
          <button className="flex w-full items-center gap-2 px-4 py-2.5 text-sm text-rose-600 hover:bg-rose-50" onClick={async () => { await logout(); router.push(routes.login); }}>
            <LogOut size={15} /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

function AIModePill() {
  const { ai } = useAuth();
  if (!ai) return null;
  const live = ai.mode === 'live';
  return (
    <span
      title={live ? `Live AI: ${ai.reasoningModel} + ${ai.embeddingModel}` : `Demo mode — deterministic mock AI (${ai.reason}). Outputs are clearly labelled.`}
      className={cx('chip hidden ring-1 ring-inset lg:inline-flex', live ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-amber-50 text-amber-700 ring-amber-200')}
    >
      {live ? <Sparkles size={12} /> : <FlaskConical size={12} />}
      {live ? 'Live AI' : 'AI Demo Mode'}
    </span>
  );
}

export default function AppLayout({ children }) {
  const { user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => setMobileOpen(false), [pathname]);
  const items = NAV[user.role];

  const sidebar = (
    <div className="flex h-full flex-col bg-gradient-to-b from-brand-600 via-brand-700 to-brand-800 text-brand-200">
      <div className="flex items-center justify-between px-5 py-5">
        <Logo light />
        <button className="rounded-lg p-1 text-slate-400 hover:text-white lg:hidden" onClick={() => setMobileOpen(false)}><X size={18} /></button>
      </div>
      <div className="mx-4 mb-4 flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2 text-xs font-semibold text-glow-200 ring-1 ring-white/10">
        <ShieldCheck size={14} /> {ROLE_LABEL[user.role]}
      </div>
      <nav className="scrollbar-thin flex-1 space-y-1 overflow-y-auto px-3">
        {items.map((it) => (
          <Link
            key={it.to}
            href={it.to}
            className={((isActive) => cx('group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition', isActive ? 'bg-white/10 text-white shadow-[inset_3px_0_0_#ffb625]' : 'text-brand-300 hover:bg-white/5 hover:text-white'))(isNavActive(pathname, it))}
          >
            <it.icon size={18} />
            {it.label}
          </Link>
        ))}
      </nav>
      <div className="m-4 rounded-2xl bg-gradient-to-br from-glow-400/15 to-white/5 p-4 ring-1 ring-white/10">
        <div className="text-xs font-semibold text-white">Every Idea Matters.</div>
        <div className="text-xs text-glow-200">Every Innovation Counts.</div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">{sidebar}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 animate-fade-in">{sidebar}</aside>
        </div>
      )}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-slate-200/70 bg-white/80 px-4 backdrop-blur sm:px-6">
          <button className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Menu size={20} /></button>
          <GlobalSearch />
          <div className="ml-auto flex items-center gap-2">
            <AIModePill />
            <NotificationBell />
            <ProfileMenu />
          </div>
        </header>
        <main className="mx-auto max-w-[1400px] animate-fade-in px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
