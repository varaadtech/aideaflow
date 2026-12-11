/**
 * IdeaLoop AI frontend — Next.js static export for S3 (+ optional CloudFront).
 *
 * `next build` writes a fully static site to ./out (no Node server needed):
 *   - output: 'export'   → HTML/JS/CSS only, deployable to any static host
 *   - trailingSlash: true → each route is emitted as <route>/index.html, which
 *     the S3 website endpoint serves for "/<route>/" without rewrite rules
 *   - images.unoptimized  → next/image has no optimizer on a static host
 *
 * Routes that need a record ID use a query string (e.g. /employee/ideas/view/?id=…)
 * because a static export cannot pre-render IDs that only exist at runtime.
 *
 * API_BASE_URL (build-time) is the API origin, e.g. https://api.example.com — the app
 * calls `${API_BASE_URL}/api/...`. Leave it empty to call same-origin /api (dev proxy,
 * CloudFront /api/* behavior, or a host rewrite). In `next dev`, /api/* is proxied to
 * API_PROXY_TARGET so the browser stays same-origin.
 */
const isDev = process.env.NODE_ENV === 'development';
const apiProxy = process.env.API_PROXY_TARGET || 'http://localhost:5000';

const nextConfig = {
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
  // Expose API_BASE_URL to browser code (Next only inlines NEXT_PUBLIC_* by default).
  env: { API_BASE_URL: process.env.API_BASE_URL || '' },
  ...(isDev && {
    // Otherwise trailingSlash would 308-redirect /api/foo → /api/foo/ before proxying.
    // App links already end in "/", so pages are unaffected.
    skipTrailingSlashRedirect: true,
    async rewrites() {
      return [{ source: '/api/:path*', destination: `${apiProxy}/api/:path*` }];
    },
  }),
};

export default nextConfig;
