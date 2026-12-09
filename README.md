# IdeaLoop AI — AI-Powered Enterprise Idea & Innovation Management

> **Every Idea Matters. Every Innovation Counts.**

IdeaLoop AI is a full-stack platform where employees submit improvement ideas inside projects, an AI layer checks quality, detects overlapping ideas, suggests improvements and scores feasibility, reviewers make the decisions (AI never approves or rejects), and admins track approved ideas through implementation to measured, verified business impact.

All names, companies and figures in the sample data are fictional.

---

## 1. Architecture

```
┌──────────────────────────┐  HTTPS /api (CORS)    ┌──────────────────────────────────────────┐
│  Next.js 16 static export│ ────────────────────▶ │  Node.js + Express REST API              │
│  React 19 · Tailwind     │      JWT bearer       │  JWT auth · role-based access (RBAC)     │
│  Recharts · Lucide       │ ◀──────────────────── │  controllers → services → Mongoose       │
│  Axios · hosted on S3    │                       │                                          │
│  (no API keys in browser)│                       │  ┌─────────────── AI layer ────────────┐ │
└──────────────────────────┘                       │  │ provider.js  live OpenAI ⇄ demo     │ │
                                                   │  │ 1 embeddingService + duplicateService│ │
                                                   │  │ 2 synthesisService (suggestions)    │ │
                                                   │  │ 3 evaluationService (5 criteria)    │ │
                                                   │  │ 4 reviewAssistantService            │ │
                                                   │  │ 5 impactService                     │ │
                                                   │  └─────────────────────────────────────┘ │
                                                   │  notifications · audit log · reminders   │
                                                   └────────────────────┬─────────────────────┘
                                                                        │
                                                  MongoDB (local / Atlas) or embedded in-memory MongoDB
```

**AI provider strategy.** The backend calls OpenAI through `services/ai/provider.js`:
- **GPT-5** (`AI_REASONING_MODEL`) for evaluation, suggestions, explanations, review assistance and impact narratives. Responses must be strict JSON.
- **text-embedding-3-small** (`AI_EMBEDDING_MODEL`) for semantic similarity.

With no `OPENAI_API_KEY`, or with `AI_MODE=demo`, every service uses a **deterministic, rule-based demo engine**:
- Similarity uses a local concept vector (`local-concept-v1`): hashed bag of words plus a domain-concept lexicon, compared by cosine.
- Every AI output is labelled **"Demo AI"** in the UI. A live call that fails falls back to demo and is labelled with the reason.

Live AI output is never faked.

**AI guardrails**
- The weighted score is computed on the server from the 5 criteria (Business Impact 25 %, Technical Feasibility 25 %, Cost & Effort 20 %, Strategic Alignment 15 %, Innovation 15 %). It is shown as *advisory*.
- Missing financial data is reported as "not quantified". Savings are never invented, and every figure is marked as an estimate.
- Similarity is a *signal*:
  - The bands are exact / strong / partial / complementary, with configurable thresholds.
  - Ideas are never auto-merged or auto-rejected. Users can link, propose a merge (a reviewer decides), or continue.
- The review assistant drafts feedback and questions but cannot take decisions. Every decision needs a human comment.
- Realized impact counts **only admin-verified actual values**. Planned targets, AI estimates and unverified reports are shown separately.

## 2. Folder structure

```
idea-log/
├── .env.example                 # copy to backend/.env
├── backend/
│   ├── package.json
│   └── src/
│       ├── server.js            # boot: DB → auto-seed → reminders → listen
│       ├── app.js               # express app, CORS, routes, errors
│       ├── config/              # env.js, db.js (MongoDB or in-memory fallback)
│       ├── middleware/          # auth.js (protect/authorize/project access), error.js
│       ├── models/              # 13+ Mongoose schemas (see §7)
│       ├── controllers/         # auth, users, projects, ideas, reviews, comments,
│       │                        # implementations, analytics, notifications
│       ├── routes/index.js      # all REST routes under /api
│       ├── services/
│       │   ├── ideaService.js   # submit pipeline, status history, full AI analysis
│       │   ├── notificationService.js · auditService.js · reminderService.js
│       │   └── ai/              # provider, embedding, duplicate, synthesis,
│       │                        # evaluation, reviewAssistant, impact, knowledge, text
│       ├── seed/                # seedData.js (fictional dataset), seed.js (CLI)
│       └── utils/               # constants (statuses, transitions), errors/validation
├── frontend/                    # Next.js (App Router) → static export in out/
│   ├── package.json · next.config.mjs · tailwind.config.mjs · postcss.config.mjs
│   ├── scripts/deploy-s3.sh     # build + aws s3 sync (+ CloudFront invalidation)
│   ├── deploy/cloudfront-index-rewrite.js  # CloudFront Function for private-bucket origins
│   └── src/
│       ├── app/                 # routes: one page.jsx per URL; role layouts guard access
│       ├── lib/routes.js        # URL builders (+ translation of API notification links)
│       ├── context/AuthContext.jsx
│       ├── services/api.js      # axios client (token, 401 handling)
│       ├── components/          # ui.jsx, charts.jsx, ideas.jsx, projects.jsx, Protected.jsx
│       ├── layouts/AppLayout.jsx# sidebar, top bar, global search, bell, profile
│       └── views/               # screen components rendered by app/**/page.jsx
│           ├── Login.jsx · NotificationsPage.jsx · IdeaDetailsPage.jsx
│           ├── employee/        # dashboard, project workspace (Insights/Create/My Ideas)
│           ├── reviewer/        # dashboard, projects, queue, review workspace, history, insights
│           └── admin/           # dashboard, org ideas, projects, users, reviewer assignment,
│                                # implementation tracking + detail, impact, reports
└── docs/API.md                  # REST API reference
```

## 3. Install & run

**Prerequisites:** Node.js 20.9+ (required by Next.js 16) and npm. MongoDB is optional (see below).

Backend:

```powershell
cd idea-log/backend
copy ..\.env.example .env      # macOS/Linux: cp ../.env.example .env
npm install
npm run dev                    # or: npm start   → http://localhost:5000/api
```

Frontend, in a second terminal:

```powershell
cd idea-log/frontend
npm install
npm run dev                    # → http://localhost:3000
```

Open **http://localhost:3000** and sign in with a demo account (§5). In dev, Next.js proxies `/api/*` to `API_PROXY_TARGET` (default `http://localhost:5000`), so no CORS setup is needed.

### Deploying: Express API + static frontend on S3

> Step-by-step AWS free-tier guide (EC2 + PM2 + Nginx/Let's Encrypt, S3 + CloudFront): **[docs/DEPLOYMENT-AWS.md](docs/DEPLOYMENT-AWS.md)**

The frontend is a **Next.js static export** (`output: 'export'`). `npm run build` writes plain HTML/JS/CSS to `frontend/out/`, with no Node server needed.

**URL scheme.** A static export cannot pre-render database IDs, so detail pages take the ID as a query string, e.g. `/employee/ideas/view/?id=…`, `/reviewer/projects/view/?id=…`, `/admin/implementation/view/?id=…`. Every route ends in `/` and is emitted as `<route>/index.html`. The API still stores notification links as `/employee/ideas/<id>`; the frontend translates them (`src/lib/routes.js → toAppHref`).

1. **Backend (Express).** Run it anywhere Node runs (EC2, ECS/Fargate, Elastic Beanstalk, App Runner…) with HTTPS in front. Set:
   - `NODE_ENV=production`, a strong `JWT_SECRET`, `MONGODB_URI`
   - `CLIENT_ORIGIN` = the public frontend origin(s), comma-separated, e.g. `https://d1234abcd.cloudfront.net`
2. **Build the frontend** with the API URL baked in (it is public, not a secret):
   ```bash
   cd frontend
   NEXT_PUBLIC_API_URL=https://api.example.com/api npm run build
   ```
3. **Upload to S3:**
   ```bash
   S3_BUCKET=my-idealoop-frontend NEXT_PUBLIC_API_URL=https://api.example.com/api    CLOUDFRONT_DISTRIBUTION_ID=E123ABC npm run deploy:s3   # distribution id optional
   ```
   `_next/static/*` is uploaded with a 1-year immutable cache. HTML is uploaded with `max-age=0,must-revalidate` so new deploys show up immediately.
4. **Serve it**, either way:
   - **S3 static website hosting:** index document `index.html`, error document `404.html`, and public-read bucket policy. Note that the website endpoint is HTTP-only.
   - **CloudFront + private bucket (recommended):** use an OAC on the REST origin and set the default root object to `index.html`. Attach `frontend/deploy/cloudfront-index-rewrite.js` as a *viewer-request* CloudFront Function, so `/admin/ideas/` resolves to `/admin/ideas/index.html`. Map 403/404 errors to `/404.html`. Query strings (`?id=`) need no forwarding, because the page reads them in the browser.

Preview the production build locally: `npm run build && npm start` (serves `out/` on :3000). Point `NEXT_PUBLIC_API_URL` at `http://localhost:5000/api` and include `http://localhost:3000` in the backend's `CLIENT_ORIGIN`.

### Database modes
| `MONGODB_URI` | Behaviour |
|---|---|
| empty (default) | Starts an **embedded in-memory MongoDB** (`mongodb-memory-server`). The first run downloads the MongoDB binary (~70 MB). Data resets on every restart, so it's ideal for demos. |
| `mongodb://127.0.0.1:27017/idea_log` | Local MongoDB. Data persists. |
| `mongodb+srv://…` | MongoDB Atlas. Optionally set `VECTOR_SEARCH=atlas` and create a vector index named `idea_embedding_index` on `ideaembeddings.vector`. |

If a URI is set but unreachable and `USE_IN_MEMORY_DB_FALLBACK=true`, the server falls back to in-memory and logs it. With `AUTO_SEED=true`, an empty database is seeded at startup. Re-seed manually with `npm run seed`, which wipes and recreates the sample data.

> **Windows note:** if the in-memory server fails with "Starting the Binary Failed", the binary path is probably too long. Set `MONGOMS_DOWNLOAD_DIR` to a short folder. By default it uses `%USERPROFILE%\.cache\mongodb-binaries`.

### AI modes
| Setting | Behaviour |
|---|---|
| `AI_MODE=auto` (default) | Live OpenAI if `OPENAI_API_KEY` is set, otherwise demo mode. |
| `AI_MODE=openai` | Always try live. Failures fall back to demo, labelled with the reason. |
| `AI_MODE=demo` | Deterministic mock AI, labelled **Demo AI** throughout the UI. |

The header pill and `GET /api/health` show the active mode. Keys live only in `backend/.env` and never reach the browser. The seed uses demo AI unless `SEED_USE_LIVE_AI=true`.

## 4. Roles & capabilities

| Role | Highlights |
|---|---|
| **Employee** | Dashboard KPIs. Assigned-project cards. Project workspace with **Insights**, **Create Idea** (live AI assistant: quality check, duplicate/overlap detection with link/merge/continue, improvement suggestions with *Apply*) and **My Ideas**. Idea details with AI evaluation, related ideas, discussion, status history, implementation progress and impact. Revise and resubmit with a response note. |
| **Reviewer** | Dashboard and assigned projects. Review queue with filters. **Review workspace** (idea and AI analysis on the left; 5 actions with required comments, AI review assistant, audit trail, merge-proposal decisions and discussion on the right). Immutable review history. Insights. |
| **Admin** | 12 KPIs and 6 charts. Org-wide ideas with 11 filters and CSV export. Project and user management (create, edit, activate/deactivate, roles, departments, project assignment). Reviewer-assignment matrix. **Implementation tracking** (owner, milestones, deadlines, progress, status, updates, blockers, completion details, planned vs. actual metrics with verification, AI impact analysis). **Impact dashboard**. **Reports** (funnel, AI vs. human decisions, top ideas, contributors, reviewer performance, milestone delivery, audit log). |

Idea lifecycle: `draft → submitted → under_review → approved | rejected | needs_revision | parked`. Then `approved → in_implementation → implemented`, driven by implementation status. Every transition is written to `StatusHistory`. Every decision is written to the immutable `Review` trail and the `AuditLog`.

## 5. Demo credentials

Sign in with **email or username**.

| Role | Email | Username | Password |
|---|---|---|---|
| Admin | `admin@idealog.demo` | `priya.raman` | `Admin@123` |
| Reviewer | `reviewer@idealog.demo` | `daniel.thomas` | `Reviewer@123` |
| Employee | `employee@idealog.demo` | `neha.kapoor` | `Employee@123` |

Other seeded users follow `firstname.lastname@idealog.demo` with their role's password:
- Reviewers: `ananya.rao`, `marcus.lee`
- Employees: `arjun.iyer`, `rahul.mehta`, `sara.dsouza`, `meera.nair`, `vikram.shah`, `tom.fernandes`
- Admin: `kabir.malhotra`

`ishaan.verma` is deactivated, to demonstrate blocked sign-in.

Sample data: 4 projects (ENG-PROD, DATA-GOV, OPS-EXC, CX-AUTO), 19 ideas across every status, reviews, comments, implementations with milestones, blockers, and verified and unverified metrics. IDEA-001, IDEA-002 and IDEA-003 (staging-environment booking) are detected as related but are **not** merged or rejected.

## 6. End-to-end demo script (≈10 minutes)

1. **Employee** (`employee@idealog.demo`):
   1. Open *Engineering Productivity* → **Create Idea**.
   2. Type a title like "Teams bot to reserve shared QA staging servers" with a short problem, solution and impact.
   3. Watch the AI assistant: the quality checklist fills in, IDEA-001/002/003 appear with overlap levels and explanations, and suggestions offer *Apply*.
   4. Click **Link** or **Continue with new idea**, then **Submit**. You land on the idea page with an advisory AI score.
2. **Reviewer** (`reviewer@idealog.demo`):
   1. The bell shows the new idea. Open it from the **Review queue**.
   2. Try **Approve** without a comment: it is blocked. Use the **AI review assistant** to draft feedback, then **Request revision** with a comment.
3. **Employee:** open the notification, edit the idea, add a response note and **Resubmit**.
4. **Reviewer:** **Approve** with a comment. An implementation record is created automatically and admins are notified.
5. **Admin** (`admin@idealog.demo`):
   1. Go to **Implementation** → open the idea.
   2. Assign an owner, set dates and add milestones. Complete one and watch progress update.
   3. Add a *Cost savings* metric with planned and actual values. It shows as *Reported · unverified* until you click **Verify**, and only then counts as realized.
   4. Run the **AI impact analysis**, which is labelled as AI insight and not a result.
6. **Admin:** check **Impact dashboard** (planned vs. verified realized), **Reports** (funnel, AI score vs. human decision, audit log) and **Organization ideas** filters plus CSV export.

## 7. Data model

`User`, `Project`, `Idea`, `IdeaEmbedding`, `AIAnalysis`, `DuplicateRelationship`, `Review`, `Comment`, `StatusHistory`, `Implementation` (with embedded updates and blockers), `Milestone`, `ImpactMetric`, `Notification`, `AuditLog`. All are in `backend/src/models/`.

## 8. Security notes

- Passwords are hashed with bcrypt. JWT expiry is configurable. Inactive accounts cannot sign in.
- RBAC is enforced on every route, plus project-scoped access: employees and reviewers only see ideas in their assigned projects, and reviewers cannot review their own ideas.
- Input is validated on the server. Errors are normalised. Regex search input is escaped.
- Change `JWT_SECRET` before any shared deployment. "Forgot password" notifies admins, who reset passwords in User Management (no email service is wired in).

See **[docs/API.md](docs/API.md)** for the REST reference. With the backend running, interactive Swagger docs are at **http://localhost:5000/api/docs** (OpenAPI JSON at `/api/docs.json`); the spec lives in `backend/src/docs/openapi.js`.
