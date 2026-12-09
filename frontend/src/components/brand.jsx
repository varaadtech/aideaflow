'use client';
import { useId } from 'react';
import { cx } from './ui';

export const APP_NAME = 'IdeaLoop AI';

/**
 * The "I" of Idea drawn as an exclamation mark: a tapered stroke with a glowing amber dot.
 * Sized in em so it scales with the surrounding text and sits on the text baseline (cap height ≈ .73em).
 */
export function BangI({ className }) {
  return (
    <span aria-hidden="true" className={cx('relative inline-block align-baseline', className)} style={{ width: '0.3em', height: '0.73em', marginRight: '0.03em' }}>
      <span className="absolute left-1/2 top-0 -translate-x-1/2 rounded-t-[0.08em] bg-current" style={{ width: '0.17em', height: '0.5em', clipPath: 'polygon(0 0,100% 0,78% 100%,22% 100%)' }} />
      <span
        className="absolute bottom-0 left-1/2 -translate-x-1/2 rounded-full bg-gradient-to-br from-glow-200 via-glow-400 to-glow-600 motion-safe:animate-flicker"
        style={{ width: '0.19em', height: '0.19em', boxShadow: '0 0 0.28em 0.05em rgba(255,182,37,.85)' }}
      />
    </span>
  );
}

/** "!deaLoop AI" wordmark. tone="light" on dark surfaces, "dark" on light ones. */
export function Wordmark({ tone = 'dark', className }) {
  const light = tone === 'light';
  return (
    <span className={cx('inline-flex items-baseline font-extrabold tracking-tight', light ? 'text-white' : 'text-brand-600', className)} role="img" aria-label={APP_NAME}>
      <BangI />
      <span>dea</span>
      <span className={light ? 'text-brand-100' : 'text-brand-500'}>Loop</span>
      <span className="ml-[0.22em] bg-gradient-to-br from-glow-300 to-glow-600 bg-clip-text text-transparent">AI</span>
    </span>
  );
}

/** Large glowing light bulb used on the sign-in hero. Animations respect prefers-reduced-motion. */
export function GlowBulb({ className, compact = false }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox={compact ? "40 22 160 236" : "-40 -40 320 320"} overflow="visible" className={className} aria-hidden="true">
      <defs>
        <radialGradient id={`${id}halo`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffd56a" stopOpacity=".75" />
          <stop offset="45%" stopColor="#ffb625" stopOpacity=".28" />
          <stop offset="100%" stopColor="#ffb625" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}glass`} cx="50%" cy="42%" r="58%">
          <stop offset="0%" stopColor="#fffbea" />
          <stop offset="38%" stopColor="#ffe08a" />
          <stop offset="78%" stopColor="#ffb625" />
          <stop offset="100%" stopColor="#e08a0c" />
        </radialGradient>
        <linearGradient id={`${id}base`} x1="0" x2="1">
          <stop offset="0%" stopColor="#8e7f7c" />
          <stop offset="50%" stopColor="#e9e3e1" />
          <stop offset="100%" stopColor="#7a6c69" />
        </linearGradient>
        <filter id={`${id}soft`} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6" /></filter>
      </defs>

      {!compact && <>
      {/* halo */}
      <g className="origin-center motion-safe:animate-halo" style={{ transformBox: 'fill-box' }}>
        <circle cx="120" cy="104" r="118" fill={`url(#${id}halo)`} />
      </g>

      {/* rays */}
      <g stroke="#ffc94f" strokeWidth="5" strokeLinecap="round" opacity=".85">
        {[-150, -120, -90, -60, -30, 0, 180].map((deg) => {
          const r1 = 96, r2 = 116, a = (deg * Math.PI) / 180;
          return <line key={deg} x1={120 + r1 * Math.cos(a)} y1={104 + r1 * Math.sin(a)} x2={120 + r2 * Math.cos(a)} y2={104 + r2 * Math.sin(a)} />;
        })}
      </g>

      </>}

      {/* glass bloom + glass */}
      <path d="M120 30c-41 0-72 31-72 72 0 27 14 44 27 58 9 10 14 20 15 32h60c1-12 6-22 15-32 13-14 27-31 27-58 0-41-31-72-72-72z" fill="#ffc94f" opacity=".55" filter={`url(#${id}soft)`} />
      <path d="M120 30c-41 0-72 31-72 72 0 27 14 44 27 58 9 10 14 20 15 32h60c1-12 6-22 15-32 13-14 27-31 27-58 0-41-31-72-72-72z" fill={`url(#${id}glass)`} stroke="#fff1c2" strokeWidth="2.5" />

      {/* filament */}
      <g fill="none" stroke="#fff8e1" strokeLinecap="round" strokeLinejoin="round" className="motion-safe:animate-flicker">
        <path d="M106 190v-38c0-8-6-12-6-22" strokeWidth="3" opacity=".9" />
        <path d="M134 190v-38c0-8 6-12 6-22" strokeWidth="3" opacity=".9" />
        <path d="M100 130l7-11 6 11 7-11 7 11 6-11 7 11" strokeWidth="3.5" />
      </g>

      {/* highlight */}
      <path d="M86 66c-12 10-18 24-18 38" fill="none" stroke="#fff" strokeOpacity=".75" strokeWidth="6" strokeLinecap="round" />

      {/* screw base */}
      <rect x="88" y="192" width="64" height="12" rx="5" fill={`url(#${id}base)`} />
      <rect x="91" y="206" width="58" height="11" rx="5" fill={`url(#${id}base)`} />
      <rect x="94" y="219" width="52" height="11" rx="5" fill={`url(#${id}base)`} />
      <path d="M104 232h32l-6 14h-20z" fill="#615553" />
      <rect x="112" y="246" width="16" height="6" rx="3" fill="#8e7f7c" />
    </svg>
  );
}

/** Compact app logo: bulb tile + wordmark (sidebar, mobile header). */
export function Logo({ light, subtitle = 'Innovation Management' }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className={cx('flex h-9 w-9 items-center justify-center rounded-xl ring-1', light ? 'bg-brand-800 ring-glow-400/30 shadow-glow' : 'bg-brand-600 ring-brand-700 shadow-lift')}>
        <GlowBulb compact className="h-7 w-7" />
      </div>
      <div className="leading-tight">
        <Wordmark tone={light ? 'light' : 'dark'} className="text-[17px]" />
        {subtitle && <div className={cx('text-[10px] font-medium', light ? 'text-brand-300' : 'text-slate-400')}>{subtitle}</div>}
      </div>
    </div>
  );
}
