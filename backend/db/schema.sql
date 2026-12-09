-- IdeaLoop AI — PostgreSQL schema (PostgreSQL 13+; gen_random_uuid() is built in).
-- Idempotent: safe to run on every start (DB_AUTO_MIGRATE=true) or via `npm run db:migrate`.
-- Column names are snake_case; the Sequelize models map them to camelCase attributes.

-- ── Users & projects ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name            text        NOT NULL,
  username        text        NOT NULL UNIQUE,
  email           text        NOT NULL UNIQUE,
  password        text        NOT NULL,
  role            text        NOT NULL DEFAULT 'employee' CHECK (role IN ('employee', 'reviewer', 'admin')),
  department      text        NOT NULL DEFAULT 'General',
  title           text        NOT NULL DEFAULT '',
  is_active       boolean     NOT NULL DEFAULT true,
  permissions     text[]      NOT NULL DEFAULT '{}',
  last_login_at   timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS projects (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name             text        NOT NULL,
  code             text        NOT NULL UNIQUE,
  description      text        NOT NULL DEFAULT '',
  department       text        NOT NULL DEFAULT 'General',
  owner_id         uuid        REFERENCES users(id) ON DELETE SET NULL,
  start_date       timestamptz,
  end_date         timestamptz,
  status           text        NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'on_hold', 'completed', 'archived')),
  strategic_goals  text[]      NOT NULL DEFAULT '{}',
  color            text        NOT NULL DEFAULT 'indigo',
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

-- One row per (project, user). Replaces Project.employees / Project.reviewers / User.assignedProjects.
CREATE TABLE IF NOT EXISTS project_members (
  project_id  uuid        NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id     uuid        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role        text        NOT NULL CHECK (role IN ('employee', 'reviewer')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, user_id)
);
CREATE INDEX IF NOT EXISTS project_members_user_idx ON project_members (user_id);

-- ── Ideas ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS ideas (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idea_code               text        NOT NULL UNIQUE,            -- human-readable, e.g. IDEA-001
  title                   text        NOT NULL,
  department              text        NOT NULL,
  project_id              uuid        NOT NULL REFERENCES projects(id),
  submitted_by_id         uuid        NOT NULL REFERENCES users(id),
  problem_statement       text        NOT NULL DEFAULT '',
  proposed_solution       text        NOT NULL DEFAULT '',
  expected_impact         text        NOT NULL DEFAULT '',
  estimated_cost          double precision CHECK (estimated_cost >= 0),
  expected_time_savings   text        NOT NULL DEFAULT '',
  supporting_explanation  text        NOT NULL DEFAULT '',
  attachments             jsonb       NOT NULL DEFAULT '[]',
  status                  text        NOT NULL DEFAULT 'draft',
  ai_score                double precision CHECK (ai_score BETWEEN 0 AND 100),
  ai_provider             text,
  last_reviewed_by_id     uuid        REFERENCES users(id) ON DELETE SET NULL,
  revision_count          integer     NOT NULL DEFAULT 0,
  submitted_at            timestamptz,
  decided_at              timestamptz,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ideas_project_idx ON ideas (project_id);
CREATE INDEX IF NOT EXISTS ideas_submitted_by_idx ON ideas (submitted_by_id);
CREATE INDEX IF NOT EXISTS ideas_status_idx ON ideas (status);

-- Was Idea.linkedIdeas[]
CREATE TABLE IF NOT EXISTS idea_links (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idea_id          uuid        NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
  related_idea_id  uuid        NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
  relation         text,
  linked_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (idea_id, related_idea_id)
);

-- Was Idea.mergeProposals[]
CREATE TABLE IF NOT EXISTS idea_merge_proposals (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idea_id          uuid        NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
  related_idea_id  uuid        NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
  proposed_by_id   uuid        REFERENCES users(id) ON DELETE SET NULL,
  note             text        NOT NULL DEFAULT '',
  status           text        NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'accepted', 'declined')),
  at               timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idea_merge_proposals_idea_idx ON idea_merge_proposals (idea_id);

-- One embedding per idea per model; similarity is computed in the app (VECTOR_SEARCH=app).
CREATE TABLE IF NOT EXISTS idea_embeddings (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idea_id     uuid        NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
  model       text        NOT NULL,
  provider    text        NOT NULL CHECK (provider IN ('openai', 'demo')),
  dimensions  integer,
  vector      double precision[] NOT NULL,
  text_hash   text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (idea_id, model)
);

CREATE TABLE IF NOT EXISTS duplicate_relationships (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idea_id                 uuid        NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
  related_idea_id         uuid        NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
  similarity              double precision NOT NULL CHECK (similarity BETWEEN 0 AND 1),
  relationship            text        NOT NULL,
  method                  text        NOT NULL CHECK (method IN ('embedding', 'local')),
  explanation             text,
  shared_aspects          text[]      NOT NULL DEFAULT '{}',
  already_covered         text[]      NOT NULL DEFAULT '{}',
  additional_value        text[]      NOT NULL DEFAULT '{}',
  combination_suggestion  text,
  provider                text,
  status                  text        NOT NULL DEFAULT 'detected' CHECK (status IN ('detected', 'linked', 'merge_proposed', 'dismissed')),
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now(),
  UNIQUE (idea_id, related_idea_id)
);
CREATE INDEX IF NOT EXISTS duplicate_relationships_related_idx ON duplicate_relationships (related_idea_id);

-- Immutable audit trail of reviewer decisions
CREATE TABLE IF NOT EXISTS reviews (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idea_id               uuid        NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
  reviewer_id           uuid        NOT NULL REFERENCES users(id),
  reviewer_name         text,
  reviewer_role         text,
  action                text        NOT NULL CHECK (action IN ('move_to_under_review', 'approve', 'reject', 'request_revision', 'park')),
  comments              text        NOT NULL DEFAULT '',
  revision_items        text[]      NOT NULL DEFAULT '{}',
  previous_status       text,
  new_status            text,
  ai_score_at_decision  double precision,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS reviews_idea_idx ON reviews (idea_id);
CREATE INDEX IF NOT EXISTS reviews_reviewer_idx ON reviews (reviewer_id);

CREATE TABLE IF NOT EXISTS comments (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idea_id     uuid        NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
  author_id   uuid        NOT NULL REFERENCES users(id),
  parent_id   uuid        REFERENCES comments(id) ON DELETE CASCADE,
  body        text        NOT NULL CHECK (length(body) <= 4000),
  kind        text        NOT NULL DEFAULT 'discussion' CHECK (kind IN ('discussion', 'revision_response', 'review_note')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS comments_idea_idx ON comments (idea_id);

CREATE TABLE IF NOT EXISTS status_history (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idea_id          uuid        NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
  from_status      text,
  to_status        text        NOT NULL,
  changed_by_id    uuid        REFERENCES users(id) ON DELETE SET NULL,
  changed_by_name  text,
  role             text,
  note             text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS status_history_idea_idx ON status_history (idea_id, created_at);

-- ── Implementation tracking ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS implementations (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idea_id             uuid        NOT NULL UNIQUE REFERENCES ideas(id) ON DELETE CASCADE,
  owner_id            uuid        REFERENCES users(id) ON DELETE SET NULL,
  status              text        NOT NULL DEFAULT 'not_started',
  progress            integer     NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  start_date          timestamptz,
  target_date         timestamptz,
  completed_date      timestamptz,
  completion_details  text        NOT NULL DEFAULT '',
  created_by_id       uuid        REFERENCES users(id) ON DELETE SET NULL,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS implementations_owner_idx ON implementations (owner_id);

-- Was Implementation.updates[]
CREATE TABLE IF NOT EXISTS implementation_updates (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  implementation_id  uuid        NOT NULL REFERENCES implementations(id) ON DELETE CASCADE,
  author_id          uuid        REFERENCES users(id) ON DELETE SET NULL,
  author_name        text,
  body               text,
  at                 timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS implementation_updates_impl_idx ON implementation_updates (implementation_id);

-- Was Implementation.blockers[]
CREATE TABLE IF NOT EXISTS implementation_blockers (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  implementation_id  uuid        NOT NULL REFERENCES implementations(id) ON DELETE CASCADE,
  description        text        NOT NULL,
  raised_by_id       uuid        REFERENCES users(id) ON DELETE SET NULL,
  raised_by_name     text,
  resolved           boolean     NOT NULL DEFAULT false,
  resolved_at        timestamptz,
  at                 timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS implementation_blockers_impl_idx ON implementation_blockers (implementation_id);

CREATE TABLE IF NOT EXISTS milestones (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  implementation_id  uuid        NOT NULL REFERENCES implementations(id) ON DELETE CASCADE,
  title              text        NOT NULL,
  description        text        NOT NULL DEFAULT '',
  due_date           timestamptz,
  status             text        NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'delayed')),
  completed_at       timestamptz,
  sort_order         integer     NOT NULL DEFAULT 0,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS milestones_impl_idx ON milestones (implementation_id);

-- planned = target/estimate; actual = measured; only verified actuals count as realized impact
CREATE TABLE IF NOT EXISTS impact_metrics (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  implementation_id  uuid        NOT NULL REFERENCES implementations(id) ON DELETE CASCADE,
  idea_id            uuid        NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
  key                text        NOT NULL CHECK (key IN ('cost_savings', 'hours_saved', 'productivity', 'error_reduction', 'efficiency', 'roi', 'custom')),
  label              text        NOT NULL,
  unit               text        NOT NULL DEFAULT '',
  planned            double precision,
  actual             double precision,
  verified           boolean     NOT NULL DEFAULT false,
  notes              text,
  recorded_by_id     uuid        REFERENCES users(id) ON DELETE SET NULL,
  measured_at        timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS impact_metrics_impl_idx ON impact_metrics (implementation_id);
CREATE INDEX IF NOT EXISTS impact_metrics_idea_idx ON impact_metrics (idea_id);

-- Stores every AI output, versioned by created_at
CREATE TABLE IF NOT EXISTS ai_analyses (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idea_id            uuid        REFERENCES ideas(id) ON DELETE CASCADE,
  implementation_id  uuid        REFERENCES implementations(id) ON DELETE CASCADE,
  type               text        NOT NULL CHECK (type IN ('evaluation', 'suggestions', 'review_assist', 'impact', 'duplicate_explanation')),
  provider           text        NOT NULL CHECK (provider IN ('openai', 'demo')),
  model              text,
  fallback_reason    text,
  weighted_score     double precision,
  result             jsonb       NOT NULL,
  requested_by_id    uuid        REFERENCES users(id) ON DELETE SET NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_analyses_lookup_idx ON ai_analyses (idea_id, type, created_at DESC);
CREATE INDEX IF NOT EXISTS ai_analyses_impl_idx ON ai_analyses (implementation_id, type, created_at DESC);

-- ── Notifications & audit ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS notifications (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type        text        NOT NULL,
  title       text        NOT NULL,
  message     text        NOT NULL DEFAULT '',
  link        text,                                   -- frontend route
  idea_id     uuid        REFERENCES ideas(id) ON DELETE CASCADE,
  project_id  uuid        REFERENCES projects(id) ON DELETE CASCADE,
  read        boolean     NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications (user_id, read, created_at DESC);

CREATE TABLE IF NOT EXISTS audit_logs (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id    uuid        REFERENCES users(id) ON DELETE SET NULL,
  actor_name  text,
  actor_role  text,
  action      text        NOT NULL,
  entity      text,
  entity_id   text,
  details     jsonb,
  ip          text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_logs_created_idx ON audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS audit_logs_action_idx ON audit_logs (action);
