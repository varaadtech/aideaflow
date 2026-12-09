'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { Mail, User, Lock, Eye, EyeOff, ArrowRight, Sparkles, Copy } from 'lucide-react';
import { useAuth, HOME } from '../context/AuthContext';
import { api, errorText } from '../services/api';
import { GlowBulb, Wordmark } from '../components/brand';
import { Modal, cx } from '../components/ui';

// Fictional demo accounts created by the seed script
const DEMO = [
  { role: 'Employee', email: 'employee@idealog.demo', username: 'neha.kapoor', password: 'Employee@123', who: 'Neha Kapoor · QA' },
  { role: 'Reviewer', email: 'reviewer@idealog.demo', username: 'daniel.thomas', password: 'Reviewer@123', who: 'Daniel Thomas · Eng. Manager' },
  { role: 'Admin', email: 'admin@idealog.demo', username: 'priya.raman', password: 'Admin@123', who: 'Priya Raman · Innovation Office' },
];

export default function Login() {
  const { login } = useAuth();
  const router = useRouter();
  const [mode, setMode] = useState('email');
  const [form, setForm] = useState({ email: '', username: '', password: '' });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [forgot, setForgot] = useState(false);
  const [forgotId, setForgotId] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    const identifier = mode === 'email' ? form.email : form.username;
    if (!identifier || !form.password) return setError(`Enter your ${mode === 'email' ? 'email address' : 'username'} and password.`);
    setBusy(true);
    try {
      const u = await login(identifier.trim(), form.password);
      toast.success(`Welcome back, ${u.name.split(' ')[0]}!`);
      router.replace(HOME[u.role]);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const useDemo = (d) => {
    setForm({ email: d.email, username: d.username, password: d.password });
    setError('');
  };

  const sendForgot = async () => {
    try {
      const r = await api.forgotPassword(forgotId);
      toast.success(r.message);
      setForgot(false);
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden overflow-hidden bg-brand-600 text-white lg:flex lg:flex-col lg:items-center lg:justify-center">
        {/* warm ambient light around the bulb */}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_38%,rgba(255,182,37,.22),transparent_55%)]" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_120%,rgba(0,0,0,.45),transparent_60%)]" />
        <div className="pointer-events-none absolute inset-0 opacity-[.07] [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:22px_22px]" />


        <div className="relative flex flex-col items-center px-10 text-center">
          {/* the idea: a bulb lighting up from the middle of the title */}
          <GlowBulb className="-mb-8 h-72 w-72 motion-safe:animate-rise xl:h-80 xl:w-80" />
          <h1 className="relative text-6xl leading-none xl:text-7xl">
            <span className="pointer-events-none absolute left-1/2 top-0 h-24 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-glow-400/25 blur-3xl" />
            <Wordmark tone="light" className="relative" />
          </h1>

          <div className="mt-8 inline-flex items-center gap-2 rounded-full bg-white/[.07] px-3.5 py-1.5 text-xs font-semibold text-glow-200 ring-1 ring-glow-300/25">
            <Sparkles size={13} /> AI-powered innovation lifecycle
          </div>
          <p className="mt-6 text-3xl font-extrabold leading-tight tracking-tight xl:text-4xl">
            Every Idea Matters.
            <span className="block bg-gradient-to-r from-glow-200 via-glow-300 to-glow-500 bg-clip-text text-transparent">Every Innovation Counts.</span>
          </p>
        </div>
      </div>

      <div className="flex items-center justify-center bg-white px-4 py-10 sm:px-10">
        <div className="w-full max-w-md">
          <div className="mb-3 lg:hidden"><GlowBulb className="h-28 w-28" /></div>
          <h2 className="text-4xl"><Wordmark /></h2>
          <p className="mt-2 text-sm font-medium text-brand-500">Every Idea Matters. <span className="text-glow-700">Every Innovation Counts.</span></p>
          <p className="mt-4 text-sm text-slate-500">Sign in with your registered email address or username.</p>

          <div className="mt-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-sm font-semibold">
            {[['email', 'Email address', Mail], ['username', 'Username', User]].map(([m, l, Icon]) => (
              <button key={m} type="button" onClick={() => setMode(m)} className={cx('flex items-center justify-center gap-2 rounded-lg py-2 transition', mode === m ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700')}>
                <Icon size={15} /> {l}
              </button>
            ))}
          </div>

          <form className="mt-5 space-y-4" onSubmit={submit} noValidate>
            {mode === 'email' ? (
              <label className="block">
                <span className="label">Email address</span>
                <div className="relative">
                  <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input className="input pl-10" type="email" autoComplete="email" placeholder="name@company.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                </div>
              </label>
            ) : (
              <label className="block">
                <span className="label">Username</span>
                <div className="relative">
                  <User size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input className="input pl-10" autoComplete="username" placeholder="firstname.lastname" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
                </div>
              </label>
            )}
            <label className="block">
              <span className="flex items-center justify-between">
                <span className="label">Password</span>
                <button type="button" onClick={() => { setForgotId(mode === 'email' ? form.email : form.username); setForgot(true); }} className="mb-1.5 text-xs font-semibold text-glow-700 hover:underline">Forgot password?</button>
              </span>
              <div className="relative">
                <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input className="input px-10" type={show ? 'text' : 'password'} autoComplete="current-password" placeholder="••••••••" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
                <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600" aria-label="Toggle password visibility">{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
              </div>
            </label>
            {error && <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700 ring-1 ring-rose-100">{error}</div>}
            <button className="btn-primary w-full py-3" disabled={busy}>
              {busy ? 'Signing in…' : <>Sign in <ArrowRight size={16} /></>}
            </button>
          </form>

          <div className="mt-8">
            <div className="mb-3 flex items-center gap-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <span className="h-px flex-1 bg-slate-200" /> Demo accounts <span className="h-px flex-1 bg-slate-200" />
            </div>
            <div className="grid gap-2">
              {DEMO.map((d) => (
                <button key={d.role} type="button" onClick={() => useDemo(d)} className="group flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-left transition hover:border-glow-300 hover:bg-glow-50/60">
                  <span>
                    <span className="block text-sm font-semibold text-slate-800">{d.role}</span>
                    <span className="block text-xs text-slate-500">{d.who} · {mode === 'email' ? d.email : d.username}</span>
                  </span>
                  <span className="flex items-center gap-1 text-xs font-semibold text-glow-700 opacity-80 group-hover:opacity-100"><Copy size={13} /> Use</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <Modal
        open={forgot}
        onClose={() => setForgot(false)}
        title="Reset your password"
        subtitle="We'll notify an administrator to reset it for you."
        size="sm"
        footer={<><button className="btn-secondary" onClick={() => setForgot(false)}>Cancel</button><button className="btn-primary" onClick={sendForgot} disabled={!forgotId}>Request reset</button></>}
      >
        <label className="block">
          <span className="label">Email or username</span>
          <input className="input" value={forgotId} onChange={(e) => setForgotId(e.target.value)} placeholder="name@company.com" />
        </label>
      </Modal>
    </div>
  );
}
