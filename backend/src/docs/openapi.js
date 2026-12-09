// OpenAPI 3.0 description of the IdeaLoop AI REST API, served by Swagger UI at /api/docs.
// Keep in step with src/routes/index.js (each route there has one entry below).
const config = require('../config/env');
const {
  ROLES, IDEA_STATUSES, REVIEW_ACTIONS, IMPLEMENTATION_STATUSES, DEPARTMENTS,
} = require('../utils/constants');

// ---------- small builders ----------
const str = (extra = {}) => ({ type: 'string', ...extra });
const num = (extra = {}) => ({ type: 'number', ...extra });
const bool = (extra = {}) => ({ type: 'boolean', ...extra });
const arr = (items, extra = {}) => ({ type: 'array', items, ...extra });
const obj = (properties, required, extra = {}) => ({ type: 'object', properties, ...(required ? { required } : {}), ...extra });
const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const ids = arr(str({ description: 'Record id (UUID)', format: 'uuid' }));

const ACCESS = {
  public: 'Public — no token needed.',
  user: 'Any signed-in user (results are limited to the projects they are assigned to).',
  reviewer: 'Reviewer or admin.',
  admin: 'Admin only.',
  owner: 'Admin, or the assigned implementation owner.',
  ideaOwner: 'The idea\'s submitter.',
};

const path = (name, description) => ({ name, in: 'path', required: true, schema: str(), description });
const query = (name, schema, description) => ({ name, in: 'query', required: false, schema, description });
const ideaParam = (name = 'id') => path(name, 'Idea id (UUID) or idea code (e.g. IDEA-006)');
const ideaRefParam = path('ideaId', 'Idea id (UUID) or idea code (e.g. IDEA-006)');

const okResponse = (description = 'Success') => ({
  description,
  content: { 'application/json': { schema: ref('Success') } },
});
const err = (name) => ({ $ref: `#/components/responses/${name}` });

/**
 * One operation. `access` picks the security + a line in the description;
 * standard error responses are added from it.
 */
function op({ tag, summary, description, access = 'user', params = [], body, bodyExample, ok, created }) {
  const o = {
    tags: [tag],
    summary,
    description: [description, `**Access:** ${ACCESS[access]}`].filter(Boolean).join('\n\n'),
    parameters: params,
    responses: {},
  };
  if (access === 'public') o.security = [];
  if (body) {
    o.requestBody = {
      required: true,
      content: { 'application/json': { schema: body, ...(bodyExample ? { example: bodyExample } : {}) } },
    };
  }
  o.responses[created ? '201' : '200'] = ok || okResponse(created ? 'Created' : 'Success');
  if (body || params.length) o.responses['400'] = err('BadRequest');
  if (access !== 'public') o.responses['401'] = err('Unauthorized');
  if (access !== 'public' && access !== 'user') o.responses['403'] = err('Forbidden');
  if (params.some((p) => p.in === 'path')) o.responses['404'] = err('NotFound');
  return o;
}

// ---------- reusable bodies ----------
const ideaDraft = obj({
  title: str({ example: 'Automated QA environment booking bot' }),
  department: str({ enum: DEPARTMENTS }),
  project: str({ description: 'Project _id' }),
  problemStatement: str(),
  proposedSolution: str(),
  expectedImpact: str(),
  estimatedCost: str(),
  expectedTimeSavings: str({ example: 'About 6 hours per week across the QA team' }),
  supportingExplanation: str(),
});

const reviewComment = obj({ comments: str({ example: 'Clear problem with a measured baseline. Approved for implementation.' }) }, ['comments']);

const userBody = obj({
  name: str(), username: str(), email: str({ format: 'email' }), password: str({ format: 'password' }),
  role: str({ enum: ROLES }), department: str({ enum: DEPARTMENTS }), title: str(),
  assignedProjects: ids, permissions: arr(str()), isActive: bool(),
});

const projectBody = obj({
  name: str(), code: str({ example: 'ENG-PROD' }), description: str(), department: str({ enum: DEPARTMENTS }),
  owner: str({ description: 'User _id' }), startDate: str({ format: 'date' }), endDate: str({ format: 'date' }),
  status: str({ enum: ['active', 'on_hold', 'completed', 'archived'] }), color: str(),
  strategicGoals: arr(str()), employees: ids, reviewers: ids,
});

const metricKeys = ['cost_savings', 'hours_saved', 'productivity', 'error_reduction', 'efficiency', 'roi', 'custom'];
const milestoneStatus = ['pending', 'in_progress', 'completed', 'delayed'];

// ---------- paths ----------
const T = {
  system: 'System', auth: 'Auth', users: 'Users', projects: 'Projects', ideas: 'Ideas',
  ai: 'AI assistant (drafts)', reviews: 'Reviews', comments: 'Comments',
  impl: 'Implementations', analytics: 'Analytics', notifications: 'Notifications',
};

const paths = {
  // System
  '/health': {
    get: op({
      tag: T.system, access: 'public', summary: 'Health check',
      description: 'Server status, database (`postgres`) and AI mode (`openai` or `demo`).',
      ok: { description: 'Healthy', content: { 'application/json': { example: { success: true, status: 'ok', db: 'memory', ai: { mode: 'demo', provider: 'demo', models: {} } } } } },
    }),
  },
  '/system/ai-status': { get: op({ tag: T.system, summary: 'Active AI provider and models' }) },
  '/audit': {
    get: op({
      tag: T.system, access: 'admin', summary: 'Audit log (newest first)',
      params: [query('limit', num({ default: 200, maximum: 1000 })), query('action', str(), 'Action prefix, e.g. `idea.` or `review.approve`')],
    }),
  },

  // Auth
  '/auth/login': {
    post: op({
      tag: T.auth, access: 'public', summary: 'Sign in',
      description: 'Returns a JWT. Click **Authorize** above and paste the `token` to call protected endpoints.',
      body: obj({ identifier: str({ description: 'Email or username' }), password: str({ format: 'password' }) }, ['identifier', 'password']),
      bodyExample: { identifier: 'admin@idealog.demo', password: 'Admin@123' },
      ok: { description: 'Signed in', content: { 'application/json': { schema: obj({ success: bool(), token: str(), user: ref('User') }) } } },
    }),
  },
  '/auth/logout': { post: op({ tag: T.auth, summary: 'Sign out (writes an audit entry)' }) },
  '/auth/me': {
    get: op({
      tag: T.auth, summary: 'Current user with assigned projects',
      ok: { description: 'Current user', content: { 'application/json': { schema: obj({ success: bool(), user: ref('User') }) } } },
    }),
  },
  '/auth/register': { post: op({ tag: T.auth, access: 'admin', summary: 'Create a user (same as POST /users)', body: userBody, created: true }) },
  '/auth/forgot-password': {
    post: op({
      tag: T.auth, access: 'public', summary: 'Request a password reset',
      description: 'Always returns a generic message, and notifies admins.',
      body: obj({ identifier: str({ description: 'Email or username' }) }, ['identifier']),
    }),
  },
  '/auth/change-password': {
    post: op({
      tag: T.auth, summary: 'Change own password',
      body: obj({ currentPassword: str({ format: 'password' }), newPassword: str({ format: 'password' }) }, ['currentPassword', 'newPassword']),
    }),
  },

  // Users
  '/users': {
    get: op({
      tag: T.users, access: 'admin', summary: 'List users',
      params: [query('role', str({ enum: ROLES })), query('department', str({ enum: DEPARTMENTS })), query('status', str({ enum: ['active', 'inactive'] })), query('q', str(), 'Search by name, username or email')],
    }),
    post: op({ tag: T.users, access: 'admin', summary: 'Create a user', body: userBody, created: true }),
  },
  '/users/{id}': {
    put: op({
      tag: T.users, access: 'admin', summary: 'Update a user',
      description: 'Any subset of fields. `password` resets it; `isActive` activates or deactivates.',
      params: [path('id', 'User _id')], body: userBody,
    }),
  },
  '/users/{id}/status': { patch: op({ tag: T.users, access: 'admin', summary: 'Activate or deactivate', params: [path('id', 'User _id')], body: obj({ isActive: bool() }, ['isActive']) }) },
  '/users/{id}/role': { patch: op({ tag: T.users, access: 'admin', summary: 'Change role', params: [path('id', 'User _id')], body: obj({ role: str({ enum: ROLES }) }, ['role']) }) },
  '/users/{id}/projects': { put: op({ tag: T.users, access: 'admin', summary: 'Assign projects', params: [path('id', 'User _id')], body: obj({ projectIds: ids }, ['projectIds']) }) },

  // Projects
  '/projects': {
    get: op({
      tag: T.projects, summary: 'List projects',
      description: 'Admins see all; others see their assigned projects. Includes `stats`, `myStats` and `timelinePct`.',
      params: [query('includeArchived', bool())],
    }),
    post: op({ tag: T.projects, access: 'admin', summary: 'Create a project', body: projectBody, created: true }),
  },
  '/projects/{id}': {
    get: op({ tag: T.projects, summary: 'Project detail', params: [path('id', 'Project _id')] }),
    put: op({ tag: T.projects, access: 'admin', summary: 'Update a project', params: [path('id', 'Project _id')], body: projectBody }),
  },
  '/projects/{id}/archive': { patch: op({ tag: T.projects, access: 'admin', summary: 'Archive or restore', params: [path('id', 'Project _id')], body: obj({ archived: bool() }, ['archived']) }) },
  '/projects/{id}/employees': { put: op({ tag: T.projects, access: 'admin', summary: 'Assign employees', params: [path('id', 'Project _id')], body: obj({ userIds: ids }, ['userIds']) }) },
  '/projects/{id}/reviewers': { put: op({ tag: T.projects, access: 'admin', summary: 'Assign reviewers', params: [path('id', 'Project _id')], body: obj({ userIds: ids }, ['userIds']) }) },

  // AI assistant on drafts (nothing saved)
  '/ideas/ai/quality': { post: op({ tag: T.ai, summary: 'Draft quality checklist and completeness %', body: ideaDraft }) },
  '/ideas/ai/duplicates': {
    post: op({
      tag: T.ai, summary: 'Find similar ideas for a draft',
      body: { allOf: [ideaDraft, obj({ excludeIdeaId: str() })] },
    }),
  },
  '/ideas/ai/suggestions': { post: op({ tag: T.ai, summary: 'Improvement suggestions for a draft', body: ideaDraft }) },
  '/ideas/ai/evaluate': {
    post: op({
      tag: T.ai, summary: 'Preview AI evaluation for a draft',
      description: 'Advisory only — the AI never approves or rejects.',
      body: ideaDraft, ok: { description: 'Evaluation', content: { 'application/json': { schema: obj({ success: bool(), evaluation: ref('Evaluation') }) } } },
    }),
  },

  // Ideas
  '/ideas/search': { get: op({ tag: T.ideas, summary: 'Quick search by title or idea code', params: [query('q', str())] }) },
  '/ideas': {
    get: op({
      tag: T.ideas, summary: 'List ideas', description: 'Filtered by role and project access.',
      params: [
        query('project', str()), query('status', str({ enum: [...IDEA_STATUSES, 'pending'] }), '`pending` = submitted + under review'),
        query('department', str({ enum: DEPARTMENTS })), query('employee', str()), query('reviewer', str()),
        query('from', str({ format: 'date' })), query('to', str({ format: 'date' })),
        query('minScore', num()), query('maxScore', num()), query('implStatus', str({ enum: IMPLEMENTATION_STATUSES })),
        query('q', str()), query('sort', str({ enum: ['newest', 'oldest', 'score', 'updated'] })),
      ],
    }),
    post: op({
      tag: T.ideas, summary: 'Create an idea (draft or submit)',
      description: 'With `submit: true` it runs the AI pipeline and notifies reviewers.',
      body: {
        allOf: [ideaDraft, obj({
          submit: bool(), linkTo: arr(str()),
          mergeWith: obj({ ideaId: str(), note: str() }),
        })],
      },
      created: true,
    }),
  },
  '/ideas/{id}': {
    get: op({
      tag: T.ideas, summary: 'Full idea bundle',
      description: 'Returns `idea, evaluation, suggestions, reviewAssist, related, reviews, comments, history, implementation, metrics, impact`.',
      params: [ideaParam()],
    }),
    put: op({
      tag: T.ideas, access: 'ideaOwner', summary: 'Edit or resubmit an idea',
      description: 'Editable in `draft` or `needs_revision`. `submit: true` submits; `responseNote` explains the changes.',
      params: [ideaParam()], body: { allOf: [ideaDraft, obj({ submit: bool(), responseNote: str() })] },
    }),
    delete: op({ tag: T.ideas, access: 'ideaOwner', summary: 'Delete a draft', params: [ideaParam()] }),
  },
  '/ideas/{id}/evaluate': { post: op({ tag: T.ideas, summary: 'Re-run the AI evaluation (advisory)', params: [ideaParam()] }) },
  '/ideas/{id}/duplicates': { get: op({ tag: T.ideas, summary: 'Similar ideas for a saved idea', params: [ideaParam()] }) },
  '/ideas/{id}/review-assist': {
    post: op({
      tag: T.ideas, access: 'reviewer', summary: 'AI review assistant',
      description: 'Strengths, concerns, questions and a suggested comment. Never decides.',
      params: [ideaParam()], body: obj({ draftComment: str() }),
    }),
  },
  '/ideas/{id}/link': { post: op({ tag: T.ideas, summary: 'Link a related idea', params: [ideaParam()], body: obj({ relatedIdeaId: str() }, ['relatedIdeaId']) }) },
  '/ideas/{id}/merge-proposal': {
    post: op({
      tag: T.ideas, summary: 'Propose a merge (a reviewer decides)',
      params: [ideaParam()], body: obj({ relatedIdeaId: str(), note: str() }, ['relatedIdeaId']),
    }),
  },
  '/ideas/{id}/merge-proposals/{pid}': {
    patch: op({
      tag: T.ideas, access: 'reviewer', summary: 'Accept or decline a merge proposal',
      description: 'Accepting links the ideas; it never deletes or rejects either.',
      params: [ideaParam(), path('pid', 'Merge proposal _id')], body: obj({ status: str({ enum: ['accepted', 'declined'] }) }, ['status']),
    }),
  },
  '/ideas/{id}/related/{relatedId}': {
    delete: op({ tag: T.ideas, access: 'reviewer', summary: 'Dismiss a detected relationship', params: [ideaParam(), path('relatedId', 'Related idea _id')] }),
  },

  // Reviews
  '/reviews/mine': { get: op({ tag: T.reviews, access: 'reviewer', summary: 'My review decisions' }) },
  '/reviews/{ideaId}/history': { get: op({ tag: T.reviews, summary: 'Decision history (immutable)', params: [ideaRefParam] }) },
  '/reviews/{ideaId}': {
    post: op({
      tag: T.reviews, access: 'reviewer', summary: 'Record a review decision',
      description: 'Comments are required for every action except `move_to_under_review`. Invalid transitions return 400; reviewing your own idea or an unassigned project returns 403. Approval creates an Implementation.',
      params: [ideaRefParam],
      body: obj({ action: str({ enum: Object.keys(REVIEW_ACTIONS) }), comments: str(), revisionItems: arr(str()) }, ['action']),
      bodyExample: { action: 'request_revision', comments: 'Please quantify the weekly conflicts.', revisionItems: ['Add a baseline'] },
    }),
  },
  '/reviews/{ideaId}/approve': { post: op({ tag: T.reviews, access: 'reviewer', summary: 'Approve', params: [ideaRefParam], body: reviewComment }) },
  '/reviews/{ideaId}/reject': { post: op({ tag: T.reviews, access: 'reviewer', summary: 'Reject', params: [ideaRefParam], body: reviewComment }) },
  '/reviews/{ideaId}/request-revision': { post: op({ tag: T.reviews, access: 'reviewer', summary: 'Request revision', params: [ideaRefParam], body: reviewComment }) },
  '/reviews/{ideaId}/park': { post: op({ tag: T.reviews, access: 'reviewer', summary: 'Park', params: [ideaRefParam], body: reviewComment }) },
  '/reviews/{ideaId}/under-review': { post: op({ tag: T.reviews, access: 'reviewer', summary: 'Move to under review', params: [ideaRefParam], body: obj({ comments: str() }) }) },

  // Comments
  '/comments/{ideaId}': {
    get: op({ tag: T.comments, summary: 'Threaded discussion', params: [ideaRefParam] }),
    post: op({
      tag: T.comments, summary: 'Add a comment', params: [ideaRefParam], created: true,
      body: obj({ body: str(), parent: str({ description: 'Parent comment _id for replies' }), kind: str({ enum: ['discussion', 'revision_response', 'review_note'] }) }, ['body']),
    }),
  },

  // Implementations
  '/implementations': {
    get: op({
      tag: T.impl, summary: 'List implementations', description: 'Admins see all; owners see their own.',
      params: [query('status', str({ enum: IMPLEMENTATION_STATUSES }))],
    }),
  },
  '/implementations/idea/{ideaId}': {
    get: op({ tag: T.impl, summary: 'Implementation bundle for an idea', params: [path('ideaId', 'Idea _id')] }),
    post: op({
      tag: T.impl, access: 'admin', summary: 'Create an implementation', params: [path('ideaId', 'Idea _id')], created: true,
      body: obj({ owner: str(), startDate: str({ format: 'date' }), targetDate: str({ format: 'date' }), status: str({ enum: IMPLEMENTATION_STATUSES }) }),
    }),
  },
  '/implementations/{id}': {
    put: op({
      tag: T.impl, access: 'owner', summary: 'Update an implementation',
      description: 'Only admins can change `owner`. Status keeps the idea in step (`in_implementation` / `implemented`).',
      params: [path('id', 'Implementation _id')],
      body: obj({ owner: str(), status: str({ enum: IMPLEMENTATION_STATUSES }), startDate: str({ format: 'date' }), targetDate: str({ format: 'date' }), progress: num({ minimum: 0, maximum: 100 }), completionDetails: str() }),
    }),
  },
  '/implementations/{id}/milestones': {
    post: op({
      tag: T.impl, access: 'owner', summary: 'Add a milestone', params: [path('id', 'Implementation _id')], created: true,
      body: obj({ title: str(), description: str(), dueDate: str({ format: 'date' }), status: str({ enum: milestoneStatus }) }, ['title']),
    }),
  },
  '/implementations/milestones/{mid}': {
    put: op({
      tag: T.impl, access: 'owner', summary: 'Update a milestone', params: [path('mid', 'Milestone _id')],
      body: obj({ title: str(), description: str(), dueDate: str({ format: 'date' }), status: str({ enum: milestoneStatus }) }),
    }),
    delete: op({ tag: T.impl, access: 'owner', summary: 'Delete a milestone', params: [path('mid', 'Milestone _id')] }),
  },
  '/implementations/{id}/updates': { post: op({ tag: T.impl, access: 'owner', summary: 'Post a progress update', params: [path('id', 'Implementation _id')], body: obj({ body: str() }, ['body']), created: true }) },
  '/implementations/{id}/blockers': { post: op({ tag: T.impl, access: 'owner', summary: 'Report a blocker (notifies admins)', params: [path('id', 'Implementation _id')], body: obj({ description: str() }, ['description']), created: true }) },
  '/implementations/{id}/blockers/{bid}': {
    patch: op({ tag: T.impl, access: 'owner', summary: 'Resolve or reopen a blocker', params: [path('id', 'Implementation _id'), path('bid', 'Blocker _id')], body: obj({ resolved: bool() }, ['resolved']) }),
  },
  '/implementations/{id}/metrics': {
    post: op({
      tag: T.impl, access: 'owner', summary: 'Add an impact metric', params: [path('id', 'Implementation _id')], created: true,
      description: 'Planned values are estimates; only an admin-verified actual value counts as realised.',
      body: obj({ key: str({ enum: metricKeys }), label: str(), unit: str(), planned: num(), actual: num(), notes: str(), verified: bool({ description: 'Admin only' }) }, ['key', 'label']),
    }),
  },
  '/implementations/metrics/{mid}': {
    put: op({
      tag: T.impl, access: 'owner', summary: 'Update a metric',
      description: 'Changing `actual` resets `verified`. Only admins can set `verified: true`, and only when an actual value exists.',
      params: [path('mid', 'Metric _id')],
      body: obj({ label: str(), unit: str(), planned: num(), actual: num(), notes: str(), verified: bool() }),
    }),
    delete: op({ tag: T.impl, access: 'admin', summary: 'Delete a metric', params: [path('mid', 'Metric _id')] }),
  },
  '/implementations/{id}/impact-analysis': {
    post: op({
      tag: T.impl, access: 'owner', summary: 'Save an impact analysis', params: [path('id', 'Implementation _id')],
      description: 'Uses only recorded numbers.',
      body: obj({ calculation: obj({}, undefined, { additionalProperties: true }), narrative: obj({ headline: str(), insights: arr(str()), provider: str(), model: str(), label: str() }) }),
    }),
  },

  // Analytics
  '/analytics/employee': { get: op({ tag: T.analytics, summary: 'My KPIs and trends', params: [query('projectId', str())] }) },
  '/analytics/reviewer': { get: op({ tag: T.analytics, access: 'reviewer', summary: 'Reviewer workload and turnaround' }) },
  '/analytics/organization': { get: op({ tag: T.analytics, access: 'admin', summary: 'Organisation KPIs, departments, projects, trends' }) },
  '/analytics/impact': { get: op({ tag: T.analytics, access: 'admin', summary: 'Planned vs verified realised impact' }) },
  '/analytics/reports': { get: op({ tag: T.analytics, access: 'admin', summary: 'Funnel, top ideas, contributors, AI vs human' }) },

  // Notifications
  '/notifications': { get: op({ tag: T.notifications, summary: 'My notifications', params: [query('unread', bool()), query('limit', num())] }) },
  '/notifications/read-all': { patch: op({ tag: T.notifications, summary: 'Mark all as read' }) },
  '/notifications/{id}/read': { patch: op({ tag: T.notifications, summary: 'Mark one as read', params: [path('id', 'Notification _id')] }) },
};

const errorResponse = (description) => ({ description, content: { 'application/json': { schema: ref('Error') } } });

module.exports = {
  openapi: '3.0.3',
  info: {
    title: 'IdeaLoop AI API',
    version: require('../../package.json').version,
    description: [
      'REST API for IdeaLoop AI — AI-powered innovation lifecycle.',
      '',
      '**How to try it:** call `POST /auth/login` with a demo account (e.g. `admin@idealog.demo` / `Admin@123`), copy the `token`, click **Authorize** and paste it.',
      '',
      'AI output is advisory only: the AI never approves or rejects an idea, and estimated benefits are never reported as achieved.',
    ].join('\n'),
  },
  servers: [{ url: '/api', description: `This server (port ${config.port})` }],
  tags: Object.values(T).map((name) => ({ name })),
  security: [{ bearerAuth: [] }],
  paths,
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'Token from POST /auth/login' },
    },
    schemas: {
      Success: obj({ success: bool({ example: true }) }, ['success'], { additionalProperties: true }),
      Error: obj({
        success: bool({ example: false }),
        message: str({ example: 'Validation failed' }),
        details: obj({}, undefined, { additionalProperties: str(), description: 'Field-level messages' }),
      }, ['success', 'message']),
      User: obj({
        _id: str(), name: str(), username: str(), email: str(), role: str({ enum: ROLES }),
        department: str(), title: str(), isActive: bool(), assignedProjects: arr(obj({ _id: str(), name: str(), code: str() })),
      }),
      Evaluation: obj({
        criteria: obj({}, undefined, { additionalProperties: obj({ score: num({ minimum: 1, maximum: 5 }), weight: num(), reasoning: str() }) }),
        weightedScore: num({ description: 'Σ (score / 5) × weight, computed on the server' }),
        summary: str(), complexity: str({ enum: ['Low', 'Medium', 'High'] }),
        costSavings: obj({ estimate: str({ nullable: true }), basis: str(), isEstimate: bool() }),
        timeSavings: obj({ annualHours: num({ nullable: true }), estimate: str({ nullable: true }), basis: str(), isEstimate: bool() }),
        roi: obj({ estimated: bool(), value: str({ nullable: true }), assumptions: arr(str()), note: str() }),
        risks: arr(str()), dependencies: arr(str()), mvp: str(),
        roadmap: arr(obj({ phase: str(), duration: str(), activities: arr(str()) })),
        dataSufficiency: str(), disclaimer: str(), provider: str({ enum: ['openai', 'demo'] }), model: str(),
      }),
    },
    responses: {
      BadRequest: errorResponse('Invalid input or status transition'),
      Unauthorized: errorResponse('Missing, invalid or expired token'),
      Forbidden: errorResponse('Your role or project access does not allow this'),
      NotFound: errorResponse('Not found'),
    },
  },
};
