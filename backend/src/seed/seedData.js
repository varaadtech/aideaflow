/**
 * Seeds IdeaLoop AI with fictional sample data: users, projects, the 8 required ideas (IDEA-001…008)
 * plus supplementary history ideas so dashboards show trends. AI analyses are produced by the real
 * AI service layer (deterministic demo mode unless SEED_USE_LIVE_AI=true and a key is configured).
 */
const config = require('../config/env');
const M = require('../models');
const { sequelize } = require('../config/db');
const provider = require('../services/ai/provider');
const { runFullAnalysis } = require('../services/ideaService');

const DAY = 864e5;
const ago = (d, h = 10) => {
  const t = new Date(Date.now() - d * DAY);
  t.setHours(h, (d * 7) % 60, 0, 0);
  return t;
};
const ahead = (d) => new Date(Date.now() + d * DAY);

async function backdate(Model, id, createdAt, updatedAt = createdAt) {
  await Model.backdate(id, createdAt, updatedAt);
}

const TABLES = [
  'audit_logs', 'notifications', 'ai_analyses', 'impact_metrics', 'milestones', 'implementation_blockers', 'implementation_updates', 'implementations',
  'status_history', 'comments', 'reviews', 'duplicate_relationships', 'idea_embeddings', 'idea_merge_proposals', 'idea_links', 'ideas',
  'project_members', 'projects', 'users',
];

async function history(idea, from, to, actor, note, at) {
  const h = await M.StatusHistory.create({
    idea: idea._id, from, to, changedBy: actor?._id, changedByName: actor?.name || 'IdeaLoop AI', role: actor?.role || 'system', note,
  });
  await backdate(M.StatusHistory, h._id, at);
}

const USERS = [
  ['Priya Raman', 'priya.raman', 'admin@idealog.demo', 'admin', 'Innovation Office', 'Head of Innovation', 'Admin@123'],
  ['Kabir Malhotra', 'kabir.malhotra', 'kabir.malhotra@idealog.demo', 'admin', 'Innovation Office', 'Innovation Program Manager', 'Admin@123'],
  ['Daniel Thomas', 'daniel.thomas', 'reviewer@idealog.demo', 'reviewer', 'Engineering', 'Engineering Manager', 'Reviewer@123'],
  ['Ananya Rao', 'ananya.rao', 'ananya.rao@idealog.demo', 'reviewer', 'Data Platform', 'Data Platform Lead', 'Reviewer@123'],
  ['Marcus Lee', 'marcus.lee', 'marcus.lee@idealog.demo', 'reviewer', 'Operations', 'Operations Director', 'Reviewer@123'],
  ['Neha Kapoor', 'neha.kapoor', 'employee@idealog.demo', 'employee', 'QA', 'Senior QA Engineer', 'Employee@123'],
  ['Rahul Mehta', 'rahul.mehta', 'rahul.mehta@idealog.demo', 'employee', 'Dev', 'Software Engineer', 'Employee@123'],
  ['Arjun Iyer', 'arjun.iyer', 'arjun.iyer@idealog.demo', 'employee', 'DevOps', 'DevOps Engineer', 'Employee@123'],
  ["Sara D'Souza", 'sara.dsouza', 'sara.dsouza@idealog.demo', 'employee', 'DBA', 'Database Administrator', 'Employee@123'],
  ['Vikram Shah', 'vikram.shah', 'vikram.shah@idealog.demo', 'employee', 'PMO', 'Project Coordinator', 'Employee@123'],
  ['Meera Nair', 'meera.nair', 'meera.nair@idealog.demo', 'employee', 'Admin', 'Office Administrator', 'Employee@123'],
  ['Tom Fernandes', 'tom.fernandes', 'tom.fernandes@idealog.demo', 'employee', 'Dev', 'Support Engineer', 'Employee@123'],
  ['Ishaan Verma', 'ishaan.verma', 'ishaan.verma@idealog.demo', 'employee', 'Dev', 'Software Engineer (former)', 'Employee@123', false],
];

// Ordered by submission date so duplicate detection compares each idea with earlier ones.
const IDEAS = [
  { id: 'IDEA-009', by: 'neha', p: 'eng', dept: 'QA', at: 210, title: 'Flaky Test Quarantine Dashboard',
    problem: 'Flaky automated tests fail randomly in about 8% of CI runs, forcing reruns and eroding trust in the regression suite.',
    solution: 'Automatically detect tests with inconsistent pass/fail history, quarantine them from blocking pipelines, and show owners a dashboard with flakiness trends.',
    impact: 'Cuts CI reruns by 40% and saves about 6 hours per week of triage.', time: '6 hours per week', cost: 4000 },
  { id: 'IDEA-005', by: 'vikram', p: 'ops', dept: 'PMO', at: 205, title: 'One-Click Client Holiday & Leave Sync',
    problem: 'Client invoices sometimes bill consultants for days they were on leave, because OOO emails, calendar invites, HRMS leave records and billing sheets are reconciled by hand every month.',
    solution: 'Compare OOO emails and calendar invites against HRMS leave records and client billing sheets.',
    impact: 'Prevents invoice disputes and saves 12 hours per month.', time: '12 hours per month', cost: 6000 },
  { id: 'IDEA-011', by: 'neha', p: 'ops', dept: 'QA', at: 165, title: 'Gamified Bug Bash Leaderboard',
    problem: 'Participation in quarterly bug bashes is low.', solution: 'A leaderboard with points and badges for bugs found during bug bashes.', impact: 'More engagement.' },
  { id: 'IDEA-016', by: 'rahul', p: 'cx', dept: 'Dev', at: 140, title: 'Proactive Outage Status Notifications',
    problem: 'During incidents customers flood support with tickets because they learn about outages before we tell them.',
    solution: 'Publish automated status updates to affected customers via email and in-app banners as soon as monitoring confirms an incident, with follow-ups on resolution.',
    impact: 'Reduces outage-related support tickets by 30% and saves about 8 hours per week for the support team.', time: '8 hours per week', cost: 9000 },
  { id: 'IDEA-003', by: 'arjun', p: 'eng', dept: 'DevOps', at: 120, title: 'Smart Staging Lock & Auto-Teardown',
    problem: 'Deployments to staging sometimes land in the middle of automated test runs, invalidating results, while idle staging containers keep running and accumulate cloud cost.',
    solution: 'Integrate CI/CD pipelines with a lock manager that prevents deployments during active automated tests and spins down idle containers.',
    impact: 'Potentially cuts cloud staging costs by 25%.', cost: 18000 },
  { id: 'IDEA-013', by: 'neha', p: 'eng', dept: 'QA', at: 85, title: 'Release Readiness Checklist Bot',
    problem: 'Release go/no-go meetings rely on manually collected status from five tools, and items are regularly missed.',
    solution: 'A bot that compiles test results, open blockers and sign-offs into a release readiness checklist before each release meeting.',
    impact: 'Saves about 3 hours per week and reduces missed checklist items.', time: '3 hours per week' },
  { id: 'IDEA-007', by: 'neha', p: 'data', dept: 'DBA', at: 75, title: 'Automated PII Masking for Lower Environments',
    problem: 'Production snapshots cloned to QA contain real customer emails, phone numbers and identification fields, creating privacy exposure, and refreshing QA data requires manual scrubbing.',
    solution: 'Automatically mask customer emails, phone numbers, and sensitive identification fields whenever production snapshots are cloned to QA.',
    impact: 'Improves privacy protection and QA data refresh.', cost: 15000 },
  { id: 'IDEA-006', by: 'meera', p: 'ops', dept: 'Admin', at: 48, title: 'Free Coffee Machine on 3rd Floor',
    problem: 'Employees on the 3rd floor walk to another floor for coffee.', solution: 'Install an espresso machine near the east wing pantry.', impact: 'Better employee mood.', cost: 2500 },
  { id: 'IDEA-010', by: 'neha', p: 'eng', dept: 'QA', at: 45, title: 'Regression Suite Parallelization',
    problem: 'The full regression suite takes 6 hours, so it only runs nightly and defects are found a day late.',
    solution: 'Split the regression suite into shards that run in parallel on ephemeral CI runners.',
    impact: 'Brings regression feedback under 1 hour.' },
  { id: 'IDEA-004', by: 'sara', p: 'data', dept: 'DBA', at: 44, title: 'AI-Assisted Database Migration Reviewer',
    problem: 'Risky SQL migrations — missing indexes, table-locking ALTER statements, no rollback plan — slip through pull-request review and cause production incidents; DBA review is a bottleneck.',
    solution: 'Scan SQL migration scripts in pull requests to flag missing indexes, table-locking ALTER statements, and rollback risks.',
    impact: 'Reduces production issues and speeds up reviews.' },
  { id: 'IDEA-014', by: 'arjun', p: 'eng', dept: 'DevOps', at: 28, title: 'Self-Service Log Search Portal',
    problem: 'Developers raise around 40 tickets a month asking DevOps to pull production logs, waiting hours for answers.',
    solution: 'Provide a role-based self-service log search portal with pre-built queries and automatic redaction of sensitive fields.',
    impact: 'Saves DevOps about 10 hours per week and cuts log-request wait time from hours to minutes.', time: '10 hours per week', cost: 7000 },
  { id: 'IDEA-001', by: 'neha', p: 'eng', dept: 'QA', at: 26, title: 'Automated QA Environment Booking Bot',
    problem: 'QA engineers across four squads compete for a small pool of shared staging servers. Reservations are tracked informally in chat, servers stay blocked after tests finish, and engineers lose time waiting or chasing owners.',
    solution: 'A Slack bot that lets QA engineers reserve staging servers in two-hour blocks and automatically releases idle reservations.',
    impact: 'Saves approximately 5 hours per week across four squads.', time: '5 hours per week' },
  { id: 'IDEA-018', by: 'vikram', p: 'ops', dept: 'PMO', at: 25, title: 'Resource Utilisation Forecast Dashboard',
    problem: 'Staffing decisions are made from stale spreadsheets, leading to bench time and last-minute hiring.',
    solution: 'A dashboard that forecasts consultant utilisation for the next 8 weeks from project plans, leave records and pipeline data.',
    impact: 'Reduces bench time by 10% and improves staffing decisions.' },
  { id: 'IDEA-015', by: 'tom', p: 'cx', dept: 'Dev', at: 18, title: 'Customer Support Ticket Auto-Triage',
    problem: 'Support agents manually read and route every incoming ticket, which delays first response by about 2 hours.',
    solution: 'Use AI to classify incoming tickets by product area and urgency and route them to the right queue, with agents able to correct the label.',
    impact: 'Cuts first-response time by 50% and saves 15 hours per week of manual routing.', time: '15 hours per week' },
  { id: 'IDEA-008', by: 'rahul', p: 'eng', dept: 'Dev', at: 16, title: 'AI-Powered Unit Test Generation',
    problem: 'Writing unit tests for legacy code is slow.', solution: 'Use AI to automatically generate unit tests for legacy code.', impact: 'Faster coding.' },
  { id: 'IDEA-002', by: 'rahul', p: 'eng', dept: 'Dev', at: 9, title: 'Shared Staging Server Scheduler in Teams',
    problem: 'Developers and testers clash over shared test environments, causing overwritten deployments and wasted test runs.',
    solution: 'A calendar booking tool inside Microsoft Teams to prevent developers and testers from clashing over test environments.',
    impact: 'Eliminates deployment collisions.' },
  { id: 'IDEA-017', by: 'sara', p: 'data', dept: 'DBA', at: 6, title: 'Automated Backup Restore Drills',
    problem: 'Database backups are taken nightly but restores are rarely tested, so recovery time is unknown.',
    solution: 'Schedule monthly automated restore drills into an isolated environment and report restore time and data integrity checks.',
    impact: 'Verifies recovery objectives and reduces risk of data loss.' },
  { id: 'IDEA-012', by: 'neha', p: 'data', dept: 'QA', at: 3, title: 'Synthetic Test Data Generator',
    problem: 'QA teams depend on production snapshots for realistic data, which is slow to refresh and risky for privacy.',
    solution: 'Generate realistic synthetic customer datasets from schema metadata and statistical profiles so QA can refresh data without copying production records.',
    impact: 'Removes PII from QA entirely and cuts data refresh time from 2 days to 2 hours.' },
];

async function seed() {
  const live = config.ai.seedUseLive && provider.isLive();
  provider.setForcedDemo(!live);
  console.log(`  Seeding with ${live ? 'LIVE' : 'demo (deterministic)'} AI`);
  try {
    await sequelize.query(`TRUNCATE ${TABLES.join(', ')} RESTART IDENTITY CASCADE`);

    // ── Users ──
    const U = {};
    for (const [name, username, email, role, department, title, password, isActive = true] of USERS) {
      U[username.split('.')[0]] = await M.User.create({ name, username, email, role, department, title, password, isActive });
    }

    // ── Projects ──
    const projectDefs = {
      eng: {
        name: 'Engineering Productivity', code: 'ENG-PROD', department: 'Engineering', owner: U.daniel, color: 'indigo',
        description: 'Remove friction from the software delivery lifecycle — environments, pipelines, testing and developer tooling.',
        employees: [U.neha, U.rahul, U.arjun, U.tom], reviewers: [U.daniel],
        strategicGoals: ['Reduce test environment and pipeline friction', 'Cut cloud and tooling costs', 'Increase test automation and code quality'],
        startDate: ago(300), endDate: ahead(180),
      },
      data: {
        name: 'Data Platform & Governance', code: 'DATA-GOV', department: 'Data', owner: U.ananya, color: 'violet',
        description: 'Make data safer and more reliable: privacy controls, database change safety and resilient data operations.',
        employees: [U.sara, U.neha, U.arjun], reviewers: [U.ananya, U.daniel],
        strategicGoals: ['Strengthen data privacy and PII protection', 'Reduce production database incidents', 'Faster, safer QA data refresh'],
        startDate: ago(240), endDate: ahead(240),
      },
      ops: {
        name: 'Operations Excellence', code: 'OPS-EXC', department: 'Operations', owner: U.marcus, color: 'blue',
        description: 'Streamline operational processes across PMO, finance and workplace services.',
        employees: [U.vikram, U.meera, U.neha], reviewers: [U.marcus],
        strategicGoals: ['Improve client billing accuracy', 'Reduce manual operational effort (hours saved)', 'Improve employee experience'],
        startDate: ago(330), endDate: ahead(30),
      },
      cx: {
        name: 'Customer Experience Automation', code: 'CX-AUTO', department: 'Customer Success', owner: U.marcus, color: 'sky',
        description: 'Use automation to resolve customer issues faster and communicate proactively.',
        employees: [U.rahul, U.tom], reviewers: [U.marcus, U.daniel],
        strategicGoals: ['Reduce support ticket volume and resolution time', 'Proactive customer communication'],
        startDate: ago(200), endDate: ahead(160),
      },
    };
    const P = {};
    for (const [key, d] of Object.entries(projectDefs)) {
      const { employees, reviewers, ...fields } = d;
      P[key] = await M.Project.create({ ...fields, owner: d.owner._id });
      await M.ProjectMember.bulkCreate([
        ...employees.map((u) => ({ projectId: P[key]._id, userId: u._id, role: 'employee' })),
        ...reviewers.map((u) => ({ projectId: P[key]._id, userId: u._id, role: 'reviewer' })),
      ]);
    }

    // ── Ideas + AI analysis ──
    for (const d of IDEAS) {
      const submittedAt = ago(d.at, 9 + (d.at % 7));
      const idea = await M.Idea.create({
        ideaId: d.id, title: d.title, department: d.dept, project: P[d.p]._id, submittedBy: U[d.by]._id,
        problemStatement: d.problem, proposedSolution: d.solution, expectedImpact: d.impact, expectedTimeSavings: d.time || '',
        estimatedCost: d.cost, status: 'submitted', submittedAt,
      });
      await history(idea, null, 'draft', U[d.by], 'Draft created', ago(d.at + 1));
      await history(idea, 'draft', 'submitted', U[d.by], 'Idea submitted', submittedAt);
      const res = await runFullAnalysis(idea, { requestedBy: U[d.by]._id });
      const aiAt = new Date(submittedAt.getTime() + 60000);
      await M.AIAnalysis.rawUpdate({ ideaId: idea._id }, { createdAt: aiAt, updatedAt: aiAt });
      await backdate(M.Idea, idea._id, ago(d.at + 1), aiAt);
      await history(idea, 'submitted', 'submitted', null, `AI analysis completed — advisory score ${res.evaluation.data.weightedScore}/100 (${res.evaluation.provider === 'openai' ? 'live AI' : 'demo AI'})`, aiAt);
      const rel = res.duplicates.matches.map((m) => `${m.ideaId} ${m.similarityPct}% ${m.relationship}`).join(', ') || 'none';
      console.log(`  ✓ ${d.id} ${d.title} — AI ${res.evaluation.data.weightedScore}/100 · related: ${rel}`);
    }

    const draft = await M.Idea.create({
      ideaId: 'IDEA-019', title: 'Visual Regression Testing Pilot', department: 'QA', project: P.eng._id, submittedBy: U.neha._id, status: 'draft',
      problemStatement: 'UI layout regressions reach production because functional tests do not check visual changes.',
    });
    await history(draft, null, 'draft', U.neha, 'Draft created', ago(2));

    // ── Reviewer decisions (immutable audit trail) ──
    const TO = { move_to_under_review: 'under_review', approve: 'approved', reject: 'rejected', request_revision: 'needs_revision', park: 'parked' };
    const LABEL = { move_to_under_review: 'Moved to Under Review', approve: 'Approved', reject: 'Rejected', request_revision: 'Revision Requested', park: 'Parked' };
    async function review(code, who, action, at, comments, revisionItems = []) {
      const idea = await M.Idea.findOne({ where: { ideaId: code } });
      const r = await M.Review.create({
        idea: idea._id, reviewer: U[who]._id, reviewerName: U[who].name, reviewerRole: U[who].role, action, comments, revisionItems,
        previousStatus: idea.status, newStatus: TO[action], aiScoreAtDecision: idea.aiScore,
      });
      await backdate(M.Review, r._id, ago(at));
      await history(idea, idea.status, TO[action], U[who], comments ? `${LABEL[action]}: ${comments.slice(0, 200)}` : LABEL[action], ago(at));
      const set = { status: TO[action], lastReviewedById: U[who]._id, updatedAt: ago(at) };
      if (['approve', 'reject'].includes(action)) set.decidedAt = ago(at);
      await M.Idea.rawUpdate({ id: idea._id }, set);
    }
    async function comment(code, who, body, at, kind = 'discussion') {
      const idea = await M.Idea.findOne({ where: { ideaId: code } });
      const c = await M.Comment.create({ idea: idea._id, author: U[who]._id, body, kind });
      await backdate(M.Comment, c._id, ago(at));
    }

    await review('IDEA-009', 'daniel', 'move_to_under_review', 205, '');
    await review('IDEA-009', 'daniel', 'approve', 196, 'Clear problem with a measured baseline (8% flaky runs). Low effort, high payoff in trust for the regression suite. Approved for implementation.');
    await review('IDEA-005', 'marcus', 'approve', 196, 'Billing disputes are a recurring escalation. Quantified savings and a contained scope — approved. Please involve Finance for billing-sheet access.');
    await review('IDEA-011', 'marcus', 'reject', 150, 'Thanks Neha. Engagement is a valid concern, but the proposal does not define the business outcome or how bug quality (not just count) would be rewarded. Happy to revisit with measurable goals.');
    await review('IDEA-016', 'marcus', 'move_to_under_review', 136, '');
    await review('IDEA-016', 'marcus', 'approve', 130, 'Strong customer impact and quantified support savings. Approved.');
    await review('IDEA-003', 'daniel', 'move_to_under_review', 113, 'Reviewing with DevOps leads.');
    await comment('IDEA-003', 'daniel', 'Do we have a baseline for current staging spend? The 25% figure needs a denominator before we can track realized savings.', 110);
    await comment('IDEA-003', 'arjun', 'Yes — staging averaged ~$12k/month last quarter (~$144k/yr), so 25% would be ~$36k/yr. I will attach the billing export.', 109);
    await review('IDEA-003', 'daniel', 'approve', 101, 'Approved. Strong cost case with a measurable baseline. Coordinate with QA so the lock manager does not block long-running suites. Related booking ideas should build on this lock layer.');
    await review('IDEA-013', 'daniel', 'move_to_under_review', 80, '');
    await review('IDEA-013', 'daniel', 'park', 70, 'Good idea, but it overlaps with the release-management tooling evaluation scheduled for Q1. Parking until that decision is made.');
    await review('IDEA-007', 'ananya', 'move_to_under_review', 70, '');
    await comment('IDEA-007', 'ananya', 'This is high priority for our privacy posture. Which columns are in scope beyond email and phone?', 68);
    await comment('IDEA-007', 'neha', 'National ID, date of birth, address lines and payment tokens. I have a draft classification sheet with Sara.', 67);
    await review('IDEA-007', 'ananya', 'approve', 62, 'Approved — material privacy risk reduction. Must include a validation report proving no raw PII remains after masking.');
    await review('IDEA-006', 'marcus', 'reject', 40, 'Appreciate the suggestion — this is a facilities request rather than a business innovation, and it has no measurable outcome. Forwarded to the Facilities team for their quarterly amenities budget.');
    await review('IDEA-010', 'daniel', 'request_revision', 38, 'Promising, but the infrastructure side is missing.', ['Estimate the extra CI runner cost per month', 'Describe how flaky or order-dependent tests will be handled when sharded', 'Quantify the expected impact on defect detection time']);
    await comment('IDEA-010', 'neha', 'Thanks Daniel — working with Arjun on runner cost estimates. Will update the proposal this sprint.', 36, 'revision_response');
    await review('IDEA-004', 'ananya', 'move_to_under_review', 40, '');
    await review('IDEA-004', 'ananya', 'approve', 31, 'Approved. Keep the scanner advisory (comments, not blocking) for the first quarter and track the false-positive rate.');
    await review('IDEA-014', 'daniel', 'approve', 15, 'Approved. Make sure redaction rules are reviewed with Security before rollout.');
    await review('IDEA-001', 'daniel', 'move_to_under_review', 20, 'Reviewing alongside IDEA-003 (lock manager) since they touch the same environments.');
    await comment('IDEA-001', 'daniel', 'Nice proposal. How would this relate to the approved lock manager in IDEA-003? Could the bot be the booking front end on top of that lock layer rather than a separate system?', 19);
    await comment('IDEA-001', 'neha', 'Good point — the bot could be the user-facing front end for reservations while IDEA-003 enforces the lock in pipelines. That avoids two sources of truth.', 18, 'revision_response');
    await review('IDEA-018', 'marcus', 'move_to_under_review', 21, '');
    await review('IDEA-015', 'marcus', 'move_to_under_review', 14, 'Interesting — checking with Support leadership on routing rules.');
    await review('IDEA-008', 'daniel', 'request_revision', 12, 'The direction is interesting, but the proposal is too thin to evaluate.', ['Define the pilot module/codebase and its current coverage baseline', 'Quantify the expected benefit (hours saved, coverage gain or defects caught)', 'Explain how engineers will validate generated tests']);

    // ── Implementations ──
    async function implement(code, def) {
      const idea = await M.Idea.findOne({ where: { ideaId: code } });
      const impl = await M.Implementation.create({
        idea: idea._id, owner: def.owner?._id, status: def.status, progress: def.progress || 0, startDate: def.start, targetDate: def.target,
        completedDate: def.completed, completionDetails: def.completionDetails || '', createdBy: U.priya._id,
      });
      await M.ImplementationUpdate.bulkCreate((def.updates || []).map(([who, body, at]) => ({ implementationId: impl._id, author: U[who]._id, authorName: U[who].name, body, at: ago(at) })));
      await M.ImplementationBlocker.bulkCreate((def.blockers || []).map(([who, description, resolved, at]) => ({ implementationId: impl._id, description, raisedBy: U[who]._id, raisedByName: U[who].name, resolved, at: ago(at), resolvedAt: resolved ? ago(at - 5) : null })));
      await backdate(M.Implementation, impl._id, def.createdAt || def.start || ago(1));
      for (const [i, [title, status, due, doneAt]] of (def.milestones || []).entries()) {
        await M.Milestone.create({ implementation: impl._id, title, status, dueDate: due, completedAt: doneAt, order: i });
      }
      for (const m of def.metrics || []) {
        const doc = await M.ImpactMetric.create({ implementation: impl._id, idea: idea._id, recordedBy: U.priya._id, ...m, measuredAt: m.actual != null ? m.measuredAt || ago(5) : undefined });
        await backdate(M.ImpactMetric, doc._id, def.start || ago(30), m.measuredAt || ago(5));
      }
      if (def.status !== 'not_started') {
        await history(idea, 'approved', 'in_implementation', U.priya, 'Implementation status: In Progress', def.start);
        let final = 'in_implementation';
        if (def.status === 'completed') {
          await history(idea, 'in_implementation', 'implemented', U.priya, 'Implementation status: Completed', def.completed);
          final = 'implemented';
        }
        await M.Idea.rawUpdate({ id: idea._id }, { status: final, updatedAt: def.completed || ago(3) });
      }
    }

    await implement('IDEA-009', {
      owner: U.neha, status: 'completed', start: ago(190), target: ago(90), completed: ago(82), progress: 100,
      completionDetails: 'Quarantine rules live across all 14 pipelines; flakiness dashboard adopted by every squad.',
      milestones: [['Flakiness detection job', 'completed', ago(170), ago(172)], ['Quarantine gate in CI', 'completed', ago(140), ago(138)], ['Owner dashboard & alerts', 'completed', ago(100), ago(95)], ['Rollout to all pipelines', 'completed', ago(90), ago(82)]],
      metrics: [
        { key: 'hours_saved', label: 'Triage hours saved', unit: 'hours/yr', planned: 288, actual: 260, verified: true, notes: 'Measured from triage time logs over 8 weeks, annualised', measuredAt: ago(40) },
        { key: 'efficiency', label: 'Reduction in CI reruns', unit: '%', planned: 40, actual: 46, verified: true, measuredAt: ago(40) },
        { key: 'cost_savings', label: 'CI compute savings', unit: 'USD/yr', planned: 9000, actual: 8100, verified: true, measuredAt: ago(40) },
      ],
      updates: [['neha', 'Rollout complete. Rerun rate down from 8.1% to 4.4% of runs.', 80]],
    });
    await implement('IDEA-005', {
      owner: U.vikram, status: 'completed', start: ago(190), target: ago(60), completed: ago(52), progress: 100,
      completionDetails: 'Reconciliation runs weekly for all client accounts; mismatches are reviewed by PMO before invoicing.',
      milestones: [['HRMS & billing data access approved', 'completed', ago(175), ago(176)], ['Matching engine for leave vs. billing', 'completed', ago(130), ago(128)], ['Pilot with two client accounts', 'completed', ago(95), ago(97)], ['Rollout to all accounts', 'completed', ago(60), ago(52)]],
      metrics: [
        { key: 'hours_saved', label: 'Manual reconciliation hours saved', unit: 'hours/yr', planned: 144, actual: 120, verified: true, measuredAt: ago(20) },
        { key: 'cost_savings', label: 'Dispute write-offs avoided + effort', unit: 'USD/yr', planned: 20000, actual: 17500, verified: true, measuredAt: ago(20) },
        { key: 'error_reduction', label: 'Reduction in invoice disputes', unit: '%', planned: 80, actual: 85, verified: true, measuredAt: ago(20) },
      ],
      blockers: [['vikram', 'Calendar API access pending IT approval', true, 160]],
    });
    await implement('IDEA-016', {
      owner: U.rahul, status: 'completed', start: ago(125), target: ago(40), completed: ago(35), progress: 100,
      completionDetails: 'Automated status notifications are live for all P1/P2 incidents.',
      milestones: [['Incident → status page integration', 'completed', ago(100), ago(101)], ['Customer targeting by affected service', 'completed', ago(70), ago(66)], ['In-app banner', 'completed', ago(45), ago(36)]],
      metrics: [
        { key: 'error_reduction', label: 'Reduction in outage-related tickets', unit: '%', planned: 30, actual: 22, verified: true, measuredAt: ago(10) },
        { key: 'cost_savings', label: 'Support effort savings', unit: 'USD/yr', planned: 12000, actual: 9800, verified: true, measuredAt: ago(10) },
        { key: 'hours_saved', label: 'Support hours saved', unit: 'hours/yr', planned: 384, actual: 300, verified: false, notes: 'Reported by support lead; awaiting time-tracking confirmation', measuredAt: ago(8) },
      ],
    });
    await implement('IDEA-003', {
      owner: U.arjun, status: 'in_progress', start: ago(92), target: ahead(24), progress: 50,
      milestones: [['Lock manager design & API', 'completed', ago(75), ago(74)], ['Pipeline integration (2 pilot services)', 'completed', ago(40), ago(38)], ['Idle container auto-teardown', 'in_progress', ahead(7)], ['Rollout to all staging environments', 'pending', ahead(24)]],
      metrics: [
        { key: 'cost_savings', label: 'Cloud staging cost savings', unit: 'USD/yr', planned: 36000, actual: 15200, verified: true, notes: 'Baseline $144k/yr; partial — pilot services only', measuredAt: ago(9) },
        { key: 'error_reduction', label: 'Test runs invalidated by deployments', unit: '% reduction', planned: 90, actual: 70, verified: false, notes: 'Reported from pilot; awaiting full-month data', measuredAt: ago(6) },
        { key: 'hours_saved', label: 'Engineer hours saved (reruns)', unit: 'hours/yr', planned: 300, actual: null },
      ],
      updates: [['arjun', 'Pilot services show staging spend down ~10% month over month. Teardown job in testing.', 9], ['priya', 'Please confirm the teardown grace period with QA before enabling.', 7]],
      blockers: [['arjun', 'Two legacy services deploy outside the standard pipeline and bypass the lock', false, 12]],
    });
    await implement('IDEA-007', {
      owner: U.sara, status: 'in_progress', start: ago(58), target: ago(5), progress: 33,
      milestones: [['Classify sensitive columns', 'completed', ago(45), ago(44)], ['Masking job for core customer DB', 'delayed', ago(12)], ['Validation report & sign-off', 'pending', ahead(10)]],
      metrics: [
        { key: 'custom', label: 'Sensitive columns masked', unit: '%', planned: 100, actual: 60, verified: false, measuredAt: ago(4) },
        { key: 'hours_saved', label: 'QA data refresh hours saved', unit: 'hours/yr', planned: 96, actual: null },
      ],
      blockers: [['sara', 'Masked national IDs break a referential check in the QA billing module', false, 10]],
    });
    await implement('IDEA-004', {
      owner: U.sara, status: 'planning', start: ago(25), target: ahead(75), progress: 0,
      milestones: [['Migration rule catalogue', 'in_progress', ahead(10)], ['PR bot prototype', 'pending', ahead(40)], ['Pilot on two repositories', 'pending', ahead(70)]],
      metrics: [
        { key: 'error_reduction', label: 'Migration-related production incidents', unit: '% reduction', planned: 75, actual: null },
        { key: 'hours_saved', label: 'DBA review hours saved', unit: 'hours/yr', planned: 200, actual: null },
      ],
    });
    await implement('IDEA-014', { status: 'not_started', createdAt: ago(15) });

    // ── Notifications (curated, backdated) ──
    const notes = [
      [U.neha, 'idea_approved', 'Your idea was approved 🎉', 'IDEA-007 “Automated PII Masking for Lower Environments” — Approved by Ananya Rao', 'IDEA-007', 62, true],
      [U.neha, 'revision_requested', 'Revision requested', 'IDEA-010 “Regression Suite Parallelization” — Revision Requested by Daniel Thomas', 'IDEA-010', 38, true],
      [U.neha, 'idea_under_review', 'Your idea is under review', 'IDEA-001 “Automated QA Environment Booking Bot” — Moved to Under Review by Daniel Thomas', 'IDEA-001', 20, true],
      [U.neha, 'review_comment', 'Reviewer comment on your idea', 'Daniel Thomas on IDEA-001: “Nice proposal. How would this relate to the approved lock manager…”', 'IDEA-001', 19, false],
      [U.neha, 'milestone_updated', 'Implementation milestone updated', 'IDEA-007: “Masking job for core customer DB” is now delayed', 'IDEA-007', 4, false],
      [U.neha, 'idea_submitted', 'Idea submitted successfully', 'IDEA-012 “Synthetic Test Data Generator” is now with reviewers.', 'IDEA-012', 3, false],
      [U.daniel, 'new_idea_for_review', 'New idea assigned for review', 'IDEA-002 “Shared Staging Server Scheduler in Teams” from Rahul Mehta', 'IDEA-002', 9, false],
      [U.daniel, 'employee_responded', 'Employee responded to feedback', 'Neha Kapoor on IDEA-001: “Good point — the bot could be the user-facing front end…”', 'IDEA-001', 18, false],
      [U.daniel, 'new_idea_for_review', 'New idea assigned for review', 'IDEA-012 “Synthetic Test Data Generator” from Neha Kapoor', 'IDEA-012', 3, false],
      [U.daniel, 'new_idea_for_review', 'New idea assigned for review', "IDEA-017 “Automated Backup Restore Drills” from Sara D'Souza", 'IDEA-017', 6, true],
      [U.priya, 'idea_approved', 'Idea approved — plan implementation', 'IDEA-014 “Self-Service Log Search Portal” approved by Daniel Thomas', 'IDEA-014', 15, false],
      [U.priya, 'milestone_completed', 'Milestone completed', 'IDEA-003: “Pipeline integration (2 pilot services)”', 'IDEA-003', 38, true],
      [U.priya, 'new_idea', 'New idea submitted', 'IDEA-012 “Synthetic Test Data Generator” by Neha Kapoor', 'IDEA-012', 3, false],
      [U.priya, 'implementation_blocker', 'Implementation blocker recorded', 'IDEA-007: Masked national IDs break a referential check in the QA billing module', 'IDEA-007', 10, false],
    ];
    for (const [u, type, title, message, code, at, read] of notes) {
      const idea = await M.Idea.findOne({ where: { ideaId: code } });
      let link = `/${u.role}/ideas/${idea._id}`;
      if (u.role === 'admin' && type !== 'new_idea') link = `/admin/implementation/${idea._id}`;
      const n = await M.Notification.create({ user: u._id, type, title, message, link, idea: idea._id, project: idea.project, read });
      await backdate(M.Notification, n._id, ago(at));
    }

    const [users, projects, ideas] = await Promise.all([M.User.count(), M.Project.count(), M.Idea.count()]);
    console.log(`✓ Seed complete: ${users} users, ${projects} projects, ${ideas} ideas`);
  } finally {
    provider.setForcedDemo(false);
  }
}

module.exports = { seed };
