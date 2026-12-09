# IdeaLoop AI — REST API reference

Base URL: `http://localhost:5000/api`. All bodies are JSON. Interactive Swagger UI: `http://localhost:5000/api/docs`.

Authenticated routes need `Authorization: Bearer <token>`, obtained from `POST /auth/login`.

Responses use `{ "success": true, ... }`. Errors use `{ "success": false, "message": "...", "details"?: {field: msg} }` with status 400/401/403/404/409/500.

**Access legend:** 🌐 public · 🔒 any signed-in user (project-scoped where relevant) · 🧑‍⚖️ reviewer or admin · 🛡️ admin only

Endpoints that take an `:id` / `:ideaId` for an idea accept the Mongo `_id`. Review and comment routes also accept the idea code (e.g. `IDEA-006`).

## System
| Method | Path | Access | Description |
|---|---|---|---|
| GET | `/health` | 🌐 | Status, DB mode (`memory`/`mongodb`), AI status `{mode, provider, models}` |
| GET | `/system/ai-status` | 🔒 | Active AI provider and models |
| GET | `/audit?limit=&action=` | 🛡️ | Audit log entries (newest first, max 1000) |

## Auth
| Method | Path | Access | Body / notes |
|---|---|---|---|
| POST | `/auth/login` | 🌐 | `{identifier, password}`, where the identifier is an email or username. Returns `{token, user}`. |
| POST | `/auth/logout` | 🔒 | Writes an audit entry |
| GET | `/auth/me` | 🔒 | Current user with assigned projects |
| POST | `/auth/register` | 🛡️ | Same body as `POST /users` |
| POST | `/auth/forgot-password` | 🌐 | `{identifier}`. Always returns a generic message; notifies admins. |
| POST | `/auth/change-password` | 🔒 | `{currentPassword, newPassword}` |

## Users 🛡️
| Method | Path | Body / notes |
|---|---|---|
| GET | `/users?role=&department=&status=active|inactive&q=` | List users with assigned projects |
| POST | `/users` | `{name, username, email, password, role, department, title, assignedProjects[], permissions[]}` |
| PUT | `/users/:id` | Any subset of the above. `password` resets it. `isActive` activates or deactivates. |
| PATCH | `/users/:id/status` | `{isActive}` |
| PATCH | `/users/:id/role` | `{role}` |
| PUT | `/users/:id/projects` | `{projectIds[]}`. Keeps project membership in sync. |

## Projects

The **Organization** project (`organizationWide: true`) is mandatory and company-wide: every employee is always a member (user and project assignments add it automatically, and it is never removed), and it cannot be archived (400).

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/projects?includeArchived=true` | 🔒 | Admin sees all; others see their assigned projects. Includes `stats`, `myStats`, `timelinePct`. |
| GET | `/projects/:id` | 🔒 | Project detail |
| POST | `/projects` | 🛡️ | `{name, code, description, department, owner, startDate, endDate, status, color, strategicGoals[], employees[], reviewers[]}` |
| PUT | `/projects/:id` | 🛡️ | Partial update |
| PATCH | `/projects/:id/archive` | 🛡️ | `{archived: true|false}` |
| PUT | `/projects/:id/employees` | 🛡️ | `{userIds[]}` |
| PUT | `/projects/:id/reviewers` | 🛡️ | `{userIds[]}` |

## Ideas
| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/ideas` | 🔒 | Filters: `project, status` (`pending` = submitted + parked), `department, employee, reviewer, from, to, minScore, maxScore, implStatus, q, sort` (`newest`/`oldest`/`score`/`updated`). Scoped by role. |
| GET | `/ideas/search?q=` | 🔒 | Quick search by title or ID (global search bar) |
| POST | `/ideas` | 🔒 | `{title, department, project, problemStatement, proposedSolution, expectedImpact, estimatedCost?, expectedTimeSavings?, supportingExplanation?, submit?: bool, linkTo?: [ideaId], mergeWith?: {ideaId, note}}`. With `submit=true` it runs the full AI pipeline and sends notifications. |
| GET | `/ideas/:id` | 🔒 | Full bundle: `idea, evaluation, suggestions, reviewAssist, related, reviews, comments, history, implementation, metrics, impact` |
| PUT | `/ideas/:id` | 🔒 owner | Editable in `draft` or `needs_revision`. `submit: true` submits or resubmits; `responseNote` explains the changes. |
| DELETE | `/ideas/:id` | 🔒 owner | Drafts only |
| POST | `/ideas/:id/evaluate` | 🔒 | Re-runs the AI evaluation (advisory) |
| GET | `/ideas/:id/duplicates` | 🔒 | Similar ideas for a saved idea |
| POST | `/ideas/:id/review-assist` | 🧑‍⚖️ | `{draftComment?}`. Returns strengths, concerns, questions and a suggested comment. Never decides. |
| POST | `/ideas/:id/link` | 🔒 | `{relatedIdeaId}`. Records a user-confirmed relationship. |
| POST | `/ideas/:id/merge-proposal` | 🔒 | `{relatedIdeaId, note}`. A reviewer must decide. |
| PATCH | `/ideas/:id/merge-proposals/:pid` | 🧑‍⚖️ | `{status: "accepted"|"declined"}`. Accepting links the ideas; it never deletes or rejects either. |
| DELETE | `/ideas/:id/related/:relatedId` | 🧑‍⚖️ | Dismisses a detected relationship |

### Live AI assistant (draft, nothing persisted)
| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/ideas/ai/quality` | draft fields | Rule-based checklist and completeness % |
| POST | `/ideas/ai/duplicates` | draft fields plus `project?`, `excludeIdeaId?` | `{method, model, provider, thresholds, fallbackReason, matches:[{ideaId, title, similarity, similarityPct, relationship, explanation, sharedAspects, alreadyCovered, additionalValue, combinationSuggestion}]}` |
| POST | `/ideas/ai/suggestions` | draft fields | Problem/solution/impact assessment and `improvedText`, MVP, complexity reduction, risks, resources, success metrics, merge opportunities |
| POST | `/ideas/ai/evaluate` | draft fields | Preview evaluation |

Every AI response carries `provider` (`openai` or `demo`), `model` and `fallbackReason`, so the UI can label it.

**Evaluation result shape:**
```json
{
  "criteria": { "businessImpact": {"score": 4, "weight": 25, "reasoning": "..."}, "technicalFeasibility": {...}, "costEffort": {...}, "strategicAlignment": {...}, "innovation": {...} },
  "weightedScore": 74,
  "summary": "...", "complexity": "Low|Medium|High",
  "costSavings": {"estimate": null, "basis": "Not quantified...", "isEstimate": true},
  "timeSavings": {"annualHours": 288, "estimate": "≈288 hours/year", "basis": "...", "isEstimate": true},
  "roi": {"estimated": false, "value": null, "assumptions": [], "note": "Insufficient data..."},
  "risks": [], "dependencies": [], "mvp": "...", "roadmap": [{"phase": "...", "duration": "...", "activities": []}],
  "dataSufficiency": "...", "disclaimer": "Advisory only — final decisions are made by human reviewers."
}
```
`weightedScore = Σ (score / 5) × weight`, computed on the server. Model output for the total is ignored.

## Reviews 🧑‍⚖️
| Method | Path | Body / notes |
|---|---|---|
| POST | `/reviews/:ideaId` | `{action, comments, revisionItems?[]}`. Actions: `approve`, `reject`, `request_revision`, `park`. Comments are required for every action. Park is only allowed from `submitted`; approve, reject and request revision work from `submitted` or `parked`. Invalid transitions return 400; reviewing your own idea or an unassigned project returns 403. |
| POST | `/reviews/:ideaId/approve` · `/reject` · `/request-revision` · `/park` | Shortcuts: `{comments}` |
| GET | `/reviews/:ideaId/history` | 🔒 Immutable decision trail |
| GET | `/reviews/mine` | The current reviewer's decisions |

Approval auto-creates an `Implementation` (`not_started`) and notifies the submitter and admins.

## Comments
| Method | Path | Access | Body |
|---|---|---|---|
| GET | `/comments/:ideaId` | 🔒 | Threaded discussion |
| POST | `/comments/:ideaId` | 🔒 | `{body, parent?, kind?: "discussion"|"revision_response"|"review_note"}` |

## Implementations
Admins manage everything. The assigned owner may update status, milestones, updates, blockers and metric values, but cannot verify.

| Method | Path | Access | Body / notes |
|---|---|---|---|
| GET | `/implementations?status=` | 🔒 | Admin: all; owner: their own. Includes `milestoneProgress`, `totals`, `scheduleStatus`, `openBlockers`, `owners` list. |
| GET | `/implementations/idea/:ideaId` | 🔒 | Bundle with milestones, metrics, computed `impact`, last `impactNarrative` |
| POST | `/implementations/idea/:ideaId` | 🛡️ | `{owner?, startDate?, targetDate?, status?}` |
| PUT | `/implementations/:id` | 🛡️/owner | `{owner (admin), status, startDate, targetDate, progress, completionDetails}`. Status syncs the idea (`in_implementation` / `implemented`). |
| POST | `/implementations/:id/milestones` | 🛡️/owner | `{title, description?, dueDate?, status?}`. Progress is recalculated from milestones. |
| PUT / DELETE | `/implementations/milestones/:mid` | 🛡️/owner | Update or delete |
| POST | `/implementations/:id/updates` | 🛡️/owner | `{body}` |
| POST | `/implementations/:id/blockers` | 🛡️/owner | `{description}`. Notifies admins. |
| PATCH | `/implementations/:id/blockers/:bid` | 🛡️/owner | `{resolved}` |
| POST | `/implementations/:id/metrics` | 🛡️/owner | `{key: cost_savings|hours_saved|productivity|error_reduction|efficiency|roi|custom, label, unit, planned?, actual?, notes?, verified? (admin)}` |
| PUT | `/implementations/metrics/:mid` | 🛡️/owner | Changing `actual` resets `verified`. Only admins can set `verified: true`, and only when an actual value exists. |
| DELETE | `/implementations/metrics/:mid` | 🛡️ | |
| POST | `/implementations/:id/impact-analysis` | 🛡️/owner | `{calculation, narrative:{headline, insights[], provider, model, label}}`. Uses only recorded numbers. |

## Analytics
| Method | Path | Access | Returns |
|---|---|---|---|
| GET | `/analytics/employee?projectId=` | 🔒 | Personal KPIs, status distribution, score trend, project breakdown |
| GET | `/analytics/reviewer` | 🧑‍⚖️ | Workload, decisions by type, turnaround, project breakdown |
| GET | `/analytics/organization` | 🛡️ | `kpis, distribution, departments, projectPerformance, monthly, implementationTrend, plannedVsRealized` |
| GET | `/analytics/impact` | 🛡️ | `totals` (planned, realized-verified, unverified savings and hours, success and realization rate), `byProject`, `byDepartment`, `ideas`, `statusBreakdown` |
| GET | `/analytics/reports` | 🛡️ | `funnel, topIdeas, contributors, reviewerPerformance, aiVsHuman, milestoneStats` |

## Notifications 🔒
| Method | Path | Notes |
|---|---|---|
| GET | `/notifications?unread=true&limit=` | `{notifications, unreadCount}` |
| PATCH | `/notifications/:id/read` | Mark one as read |
| PATCH | `/notifications/read-all` | Mark all as read |

Notification types: `new_idea`, `idea_approved`, `idea_rejected`, `idea_parked`, `revision_requested`, `employee_responded`, `review_comment`, `merge_proposed`, `implementation_owner`, `implementation_update`, `implementation_delayed`, `implementation_blocker`, `milestone_updated`, `milestone_completed`, `pending_review_reminder` (pending more than 3 days), `password_reset_request`.

## Example

```bash
TOKEN=$(curl -s localhost:5000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"identifier":"reviewer@idealog.demo","password":"Reviewer@123"}' | jq -r .token)

curl -s localhost:5000/api/ideas?status=pending -H "Authorization: Bearer $TOKEN" | jq '.ideas[].ideaId'

curl -s -X POST localhost:5000/api/reviews/IDEA-002 -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"action":"request_revision","comments":"Please quantify the weekly conflicts and align with IDEA-003."}'
```
