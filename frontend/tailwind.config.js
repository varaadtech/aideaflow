/** @type {import('tailwindcss').Config} */
// IdeaLoop AI theme — warm charcoal anchored on #2C2727 (brand-600) with an amber "glow" accent for the bulb.
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'] },
      colors: {
        brand: { 50: '#f7f5f5', 100: '#ece8e7', 200: '#d8d0ce', 300: '#b7aba8', 400: '#8e7f7c', 500: '#615553', 600: '#2c2727', 700: '#242020', 800: '#1c1919', 900: '#141212', 950: '#0c0b0b' },
        glow: { 50: '#fff8eb', 100: '#ffedc7', 200: '#ffdc8c', 300: '#ffc94f', 400: '#ffb625', 500: '#f59e0b', 600: '#d97706', 700: '#b45309', 800: '#92400e' },
      },
      boxShadow: {
        card: '0 1px 2px rgba(44,39,39,.04), 0 1px 3px rgba(44,39,39,.07)',
        lift: '0 10px 30px -12px rgba(44,39,39,.35)',
        glow: '0 0 24px -4px rgba(255,182,37,.55)',
      },
      keyframes: {
        fadeIn: { from: { opacity: 0, transform: 'translateY(4px)' }, to: { opacity: 1, transform: 'none' } },
        halo: { '0%,100%': { opacity: 0.75, transform: 'scale(1)' }, '50%': { opacity: 1, transform: 'scale(1.06)' } },
        flicker: { '0%,100%': { opacity: 1 }, '45%': { opacity: 0.85 }, '50%': { opacity: 1 }, '53%': { opacity: 0.9 } },
        rise: { from: { opacity: 0, transform: 'translateY(18px) scale(.96)' }, to: { opacity: 1, transform: 'none' } },
      },
      animation: {
        'fade-in': 'fadeIn .25s ease-out',
        halo: 'halo 3.6s ease-in-out infinite',
        flicker: 'flicker 4s linear infinite',
        rise: 'rise .9s cubic-bezier(.2,.8,.2,1) both',
      },
    },
  },
  plugins: [],
};
