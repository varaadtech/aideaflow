const ROLES = ['employee', 'reviewer', 'admin'];

const IDEA_STATUSES = [
  'draft',
  'submitted',
  'approved',
  'rejected',
  'needs_revision',
  'parked',
  'in_implementation',
  'implemented',
];

const STATUS_LABELS = {
  draft: 'Draft',
  submitted: 'Submitted',
  ai_analysis: 'AI Analysis',
  approved: 'Approved',
  rejected: 'Rejected',
  needs_revision: 'Needs Revision',
  parked: 'Parked',
  in_implementation: 'In Implementation',
  implemented: 'Implemented',
};

// Ideas waiting for a reviewer decision (parked ideas stay pending until a reviewer decides)
const PENDING_STATUSES = ['submitted', 'parked'];
// Ideas that passed review (approved or further along)
const APPROVED_FAMILY = ['approved', 'in_implementation', 'implemented'];

// Reviewer decision actions → target status, allowed source statuses
const REVIEW_ACTIONS = {
  approve: { to: 'approved', from: ['submitted', 'parked'], label: 'Approved', requireComment: true },
  reject: { to: 'rejected', from: ['submitted', 'parked'], label: 'Rejected', requireComment: true },
  request_revision: { to: 'needs_revision', from: ['submitted', 'parked'], label: 'Revision Requested', requireComment: true },
  park: { to: 'parked', from: ['submitted'], label: 'Parked', requireComment: true },
};

const IMPLEMENTATION_STATUSES = ['not_started', 'planning', 'in_progress', 'on_hold', 'completed', 'cancelled'];

const RELATIONSHIPS = ['exact_duplicate', 'strong_overlap', 'partial_overlap', 'complementary', 'unique'];

// AI evaluation criteria and weights (must sum to 1)
const CRITERIA = [
  { key: 'businessImpact', label: 'Business Impact', weight: 0.25 },
  { key: 'technicalFeasibility', label: 'Technical Feasibility', weight: 0.25 },
  { key: 'costEffort', label: 'Cost and Effort', weight: 0.2 },
  { key: 'strategicAlignment', label: 'Strategic Alignment', weight: 0.15 },
  { key: 'innovation', label: 'Innovation and Originality', weight: 0.15 },
];

const DEPARTMENTS = ['QA', 'Dev', 'DevOps', 'DBA', 'PMO', 'Admin', 'Product', 'Security', 'HR', 'Finance'];

module.exports = {
  ROLES,
  IDEA_STATUSES,
  STATUS_LABELS,
  PENDING_STATUSES,
  APPROVED_FAMILY,
  REVIEW_ACTIONS,
  IMPLEMENTATION_STATUSES,
  RELATIONSHIPS,
  CRITERIA,
  DEPARTMENTS,
};
