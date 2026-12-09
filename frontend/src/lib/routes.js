/**
 * Central URL builders. The app is a static export, so routes that need a record
 * ID take it as a query string (…/view/?id=…) instead of a path segment.
 * Paths end in "/" to match `trailingSlash: true` (S3 serves <path>/index.html).
 */
const withQuery = (path, params = {}) => {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString();
  return q ? `${path}?${q}` : path;
};

export const routes = {
  login: '/login/',
  home: (role) => `/${role}/`,
  notifications: (role) => `/${role}/notifications/`,
  idea: (role, id) => withQuery(`/${role}/ideas/view/`, { id }),
  employeeProject: (id, params) => withQuery('/employee/projects/view/', { id, ...params }),
  reviewerProject: (id) => withQuery('/reviewer/projects/view/', { id }),
  implementation: (ideaId) => withQuery('/admin/implementation/view/', { id: ideaId }),
};

/**
 * Notification links stored by the API use path-style routes such as
 * "/employee/ideas/<id>". Translate them to this app's static-export URLs.
 */
const LEGACY = /^\/(employee|reviewer|admin)\/(ideas|projects|implementation)\/([^/?#]+)\/?(?:\?(.*))?$/;
export function toAppHref(link) {
  if (!link) return link;
  const m = link.match(LEGACY);
  if (!m || m[3] === 'view') return link;
  const [, role, section, id, rest] = m;
  const extra = Object.fromEntries(new URLSearchParams(rest || ''));
  return withQuery(`/${role}/${section}/view/`, { id, ...extra });
}

/** Path comparison that ignores the trailing slash. */
export const samePath = (a, b) => a.replace(/\/+$/, '') === b.replace(/\/+$/, '');
