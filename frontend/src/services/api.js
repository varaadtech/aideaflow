import axios from 'axios';

const TOKEN_KEY = 'idealog_token';
export const tokenStore = {
  get: () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } },
  set: (t) => { try { localStorage.setItem(TOKEN_KEY, t); } catch { /* ignore */ } },
  clear: () => { try { localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ } },
};

const STATUS_TEXT = {
  403: "You don't have permission to do that.",
  404: 'Not found — it may have been removed.',
  502: 'The API is unreachable right now. Please try again shortly.',
  503: 'The API is unavailable right now. Please try again shortly.',
  504: 'The request took too long. Please try again.',
};

/**
 * API_BASE_URL: origin of the Express API, e.g. https://api.example.com (without /api).
 * It is read at build time (next.config.mjs) and baked into the static bundle.
 * Empty → same-origin "/api" (next dev proxy, CloudFront /api/* behavior or an Amplify /api rewrite).
 * A trailing "/" or "/api" is tolerated, so https://api.example.com/api/ also works.
 */
const API_BASE_URL = String(process.env.API_BASE_URL || '').trim().replace(/\/+$/, '').replace(/\/api$/, '');
export const API_URL = `${API_BASE_URL}/api`;

const http = axios.create({ baseURL: API_URL, timeout: 120000 });

http.interceptors.request.use((cfg) => {
  const t = tokenStore.get();
  if (t) cfg.headers.Authorization = `Bearer ${t}`;
  return cfg;
});
http.interceptors.response.use(
  (r) => r.data,
  (err) => {
    if (err.response?.status === 401 && !err.config.url.includes('/auth/login')) {
      tokenStore.clear();
      window.dispatchEvent(new Event('idealog:unauthorized'));
    }
    // Behind CloudFront, distribution-wide error pages can replace an API 403/404 body with HTML,
    // so only trust JSON bodies and otherwise fall back to a message based on the status.
    const status = err.response?.status;
    const data = err.response?.data && typeof err.response.data === 'object' ? err.response.data : undefined;
    const fallback = err.code === 'ECONNABORTED' ? 'Request timed out'
      : !err.response ? 'Network error — is the API running?'
      : STATUS_TEXT[status] || `Request failed (${status})`;
    const e = new Error(data?.message || fallback);
    e.details = data?.details;
    e.status = err.response?.status;
    return Promise.reject(e);
  }
);

export const errorText = (e) => (e?.details ? `${e.message}: ${Object.values(e.details).join(', ')}` : e?.message || 'Something went wrong');

const qs = (params = {}) => {
  const p = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null));
  const s = new URLSearchParams(p).toString();
  return s ? `?${s}` : '';
};

export const api = {
  // auth
  login: (identifier, password) => http.post('/auth/login', { identifier, password }),
  logout: () => http.post('/auth/logout'),
  me: () => http.get('/auth/me'),
  forgotPassword: (identifier) => http.post('/auth/forgot-password', { identifier }),
  changePassword: (currentPassword, newPassword) => http.post('/auth/change-password', { currentPassword, newPassword }),
  health: () => http.get('/health'),
  // users
  users: (params) => http.get(`/users${qs(params)}`),
  createUser: (body) => http.post('/users', body),
  updateUser: (id, body) => http.put(`/users/${id}`, body),
  setUserProjects: (id, projectIds) => http.put(`/users/${id}/projects`, { projectIds }),
  // projects
  projects: (params) => http.get(`/projects${qs(params)}`),
  project: (id) => http.get(`/projects/${id}`),
  createProject: (body) => http.post('/projects', body),
  updateProject: (id, body) => http.put(`/projects/${id}`, body),
  archiveProject: (id, archived = true) => http.patch(`/projects/${id}/archive`, { archived }),
  setProjectEmployees: (id, userIds) => http.put(`/projects/${id}/employees`, { userIds }),
  setProjectReviewers: (id, userIds) => http.put(`/projects/${id}/reviewers`, { userIds }),
  // ideas
  ideas: (params) => http.get(`/ideas${qs(params)}`),
  searchIdeas: (q) => http.get(`/ideas/search${qs({ q })}`),
  idea: (id) => http.get(`/ideas/${id}`),
  createIdea: (body) => http.post('/ideas', body),
  updateIdea: (id, body) => http.put(`/ideas/${id}`, body),
  deleteIdea: (id) => http.delete(`/ideas/${id}`),
  aiDuplicates: (draft) => http.post('/ideas/ai/duplicates', draft),
  aiSuggestions: (draft) => http.post('/ideas/ai/suggestions', draft),
  aiQuality: (draft) => http.post('/ideas/ai/quality', draft),
  reevaluate: (id) => http.post(`/ideas/${id}/evaluate`),
  reviewAssist: (id, draftComment) => http.post(`/ideas/${id}/review-assist`, { draftComment }),
  linkIdea: (id, relatedIdeaId) => http.post(`/ideas/${id}/link`, { relatedIdeaId }),
  proposeMerge: (id, relatedIdeaId, note) => http.post(`/ideas/${id}/merge-proposal`, { relatedIdeaId, note }),
  decideMerge: (id, pid, status) => http.patch(`/ideas/${id}/merge-proposals/${pid}`, { status }),
  dismissRelation: (id, relatedId) => http.delete(`/ideas/${id}/related/${relatedId}`),
  // reviews & comments
  review: (ideaId, action, comments, revisionItems) => http.post(`/reviews/${ideaId}`, { action, comments, revisionItems }),
  myReviews: (params) => http.get(`/reviews/mine${qs(params)}`),
  comments: (ideaId) => http.get(`/comments/${ideaId}`),
  addComment: (ideaId, body, parent, kind) => http.post(`/comments/${ideaId}`, { body, parent, kind }),
  // implementation
  implementations: (params) => http.get(`/implementations${qs(params)}`),
  implementationByIdea: (ideaId) => http.get(`/implementations/idea/${ideaId}`),
  createImplementation: (ideaId, body) => http.post(`/implementations/idea/${ideaId}`, body),
  updateImplementation: (id, body) => http.put(`/implementations/${id}`, body),
  addMilestone: (id, body) => http.post(`/implementations/${id}/milestones`, body),
  updateMilestone: (mid, body) => http.put(`/implementations/milestones/${mid}`, body),
  deleteMilestone: (mid) => http.delete(`/implementations/milestones/${mid}`),
  addImplUpdate: (id, body) => http.post(`/implementations/${id}/updates`, { body }),
  addBlocker: (id, description) => http.post(`/implementations/${id}/blockers`, { description }),
  updateBlocker: (id, bid, resolved) => http.patch(`/implementations/${id}/blockers/${bid}`, { resolved }),
  addMetric: (id, body) => http.post(`/implementations/${id}/metrics`, body),
  updateMetric: (mid, body) => http.put(`/implementations/metrics/${mid}`, body),
  deleteMetric: (mid) => http.delete(`/implementations/metrics/${mid}`),
  impactAnalysis: (id) => http.post(`/implementations/${id}/impact-analysis`),
  // analytics
  employeeInsights: (projectId) => http.get(`/analytics/employee${qs({ projectId })}`),
  reviewerInsights: () => http.get('/analytics/reviewer'),
  orgInsights: () => http.get('/analytics/organization'),
  impactInsights: () => http.get('/analytics/impact'),
  reports: () => http.get('/analytics/reports'),
  audit: (params) => http.get(`/audit${qs(params)}`),
  // notifications
  notifications: (params) => http.get(`/notifications${qs(params)}`),
  readNotification: (id) => http.patch(`/notifications/${id}/read`),
  readAllNotifications: () => http.patch('/notifications/read-all'),
};
