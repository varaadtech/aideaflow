const { BaseModel, sequelize, DataTypes, ID, FK, text, num, int, date, json, oneOf } = require('./base');
const { IDEA_STATUSES } = require('../utils/constants');

class Idea extends BaseModel {
  fullText() {
    return [this.title, this.problemStatement, this.proposedSolution, this.expectedImpact, this.supportingExplanation].filter(Boolean).join('\n');
  }
}

Idea.init(
  {
    id: ID,
    ideaId: text('ideaId', { allowNull: false, unique: true, field: 'idea_code' }), // human-readable, e.g. IDEA-001
    title: text('title', { allowNull: false, trim: true, validate: { len: { args: [1, 160], msg: 'Idea title must be at most 160 characters' } } }),
    department: text('department', { allowNull: false, trim: true }),
    projectId: FK(false),
    submittedById: FK(false),
    problemStatement: text('problemStatement', { allowNull: false, trim: true, defaultValue: '' }),
    proposedSolution: text('proposedSolution', { allowNull: false, trim: true, defaultValue: '' }),
    expectedImpact: text('expectedImpact', { allowNull: false, trim: true, defaultValue: '' }),
    estimatedCost: num({ validate: { min: 0 } }),
    expectedTimeSavings: text('expectedTimeSavings', { allowNull: false, trim: true, defaultValue: '' }),
    supportingExplanation: text('supportingExplanation', { allowNull: false, trim: true, defaultValue: '' }),
    attachments: json(false, []), // [{ name, url, size }] — future-ready
    status: oneOf(IDEA_STATUSES, { defaultValue: 'draft' }),
    aiScore: num({ validate: { min: 0, max: 100 } }),
    aiProvider: { type: DataTypes.TEXT },
    lastReviewedById: FK(),
    revisionCount: int(0),
    submittedAt: date(),
    decidedAt: date(),
  },
  { sequelize, modelName: 'Idea', tableName: 'ideas' }
);

module.exports = Idea;
