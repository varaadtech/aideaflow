const { order } = require('./base');
const User = require('./User');
const Project = require('./Project');
const ProjectMember = require('./ProjectMember');
const Idea = require('./Idea');
const IdeaLink = require('./IdeaLink');
const MergeProposal = require('./MergeProposal');
const IdeaEmbedding = require('./IdeaEmbedding');
const AIAnalysis = require('./AIAnalysis');
const DuplicateRelationship = require('./DuplicateRelationship');
const Review = require('./Review');
const Comment = require('./Comment');
const StatusHistory = require('./StatusHistory');
const Implementation = require('./Implementation');
const ImplementationUpdate = require('./ImplementationUpdate');
const ImplementationBlocker = require('./ImplementationBlocker');
const Milestone = require('./Milestone');
const ImpactMetric = require('./ImpactMetric');
const Notification = require('./Notification');
const AuditLog = require('./AuditLog');

/** belongsTo + Mongoose-style ref accessor (doc.alias = object when loaded, else id). */
function ref(Source, alias, Target, foreignKey = `${alias}Id`) {
  Source.belongsTo(Target, { as: alias, foreignKey, constraints: false });
  Source.defineRefs({ [alias]: foreignKey });
}

ref(Project, 'owner', User);

ref(Idea, 'project', Project);
ref(Idea, 'submittedBy', User);
ref(Idea, 'lastReviewedBy', User);
ref(IdeaLink, 'idea', Idea, 'relatedIdeaId');
ref(MergeProposal, 'idea', Idea, 'relatedIdeaId');
ref(MergeProposal, 'proposedBy', User);
ref(IdeaEmbedding, 'idea', Idea);
ref(AIAnalysis, 'idea', Idea);
ref(AIAnalysis, 'implementation', Implementation);
ref(AIAnalysis, 'requestedBy', User);
ref(DuplicateRelationship, 'idea', Idea);
ref(DuplicateRelationship, 'relatedIdea', Idea);
ref(Review, 'idea', Idea);
ref(Review, 'reviewer', User);
ref(Comment, 'idea', Idea);
ref(Comment, 'author', User);
ref(Comment, 'parent', Comment);
ref(StatusHistory, 'idea', Idea);
ref(StatusHistory, 'changedBy', User);
ref(Implementation, 'idea', Idea);
ref(Implementation, 'owner', User);
ref(Implementation, 'createdBy', User);
ref(ImplementationUpdate, 'author', User);
ref(ImplementationBlocker, 'raisedBy', User);
ref(Milestone, 'implementation', Implementation);
ref(ImpactMetric, 'implementation', Implementation);
ref(ImpactMetric, 'idea', Idea);
ref(ImpactMetric, 'recordedBy', User);
ref(Notification, 'user', User);
ref(Notification, 'idea', Idea);
ref(Notification, 'project', Project);
ref(AuditLog, 'actor', User);

// Former embedded arrays
Idea.hasMany(IdeaLink, { as: 'linkedIdeas', foreignKey: 'parentId', constraints: false });
Idea.hasMany(MergeProposal, { as: 'mergeProposals', foreignKey: 'parentId', constraints: false });
Implementation.hasMany(ImplementationUpdate, { as: 'updates', foreignKey: 'implementationId', constraints: false });
Implementation.hasMany(ImplementationBlocker, { as: 'blockers', foreignKey: 'implementationId', constraints: false });

// Project membership (one table, three views of it)
const through = (role) => ({ model: ProjectMember, unique: false, ...(role ? { scope: { role } } : {}) });
Project.belongsToMany(User, { as: 'employees', through: through('employee'), foreignKey: 'projectId', otherKey: 'userId', constraints: false });
Project.belongsToMany(User, { as: 'reviewers', through: through('reviewer'), foreignKey: 'projectId', otherKey: 'userId', constraints: false });
User.belongsToMany(Project, { as: 'assignedProjects', through: through(), foreignKey: 'userId', otherKey: 'projectId', constraints: false });

/**
 * Includes that rebuild the former embedded arrays, in insertion order.
 * `detail` also loads the linked ideas / proposer like the old nested populate.
 */
const EMBED = {
  idea: (detail = false) => [
    { association: 'linkedIdeas', separate: true, order: order({ linkedAt: 1 }), ...(detail ? { include: [IdeaLink.inc('idea', 'ideaId title status')] } : {}) },
    { association: 'mergeProposals', separate: true, order: order({ at: 1 }), ...(detail ? { include: [MergeProposal.inc('idea', 'ideaId title status'), MergeProposal.inc('proposedBy', 'name')] } : {}) },
  ],
  implementation: () => [
    { association: 'updates', separate: true, order: order({ at: 1 }) },
    { association: 'blockers', separate: true, order: order({ at: 1 }) },
  ],
};

module.exports = {
  User,
  Project,
  ProjectMember,
  Idea,
  IdeaLink,
  MergeProposal,
  IdeaEmbedding,
  AIAnalysis,
  DuplicateRelationship,
  Review,
  Comment,
  StatusHistory,
  Implementation,
  ImplementationUpdate,
  ImplementationBlocker,
  Milestone,
  ImpactMetric,
  Notification,
  AuditLog,
  EMBED,
};
