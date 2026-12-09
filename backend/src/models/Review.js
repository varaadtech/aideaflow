const { BaseModel, sequelize, DataTypes, ID, FK, text, textArray, num, oneOf } = require('./base');

// Immutable audit trail of reviewer decisions. Never updated or deleted by the API.
class Review extends BaseModel {}

Review.init(
  {
    id: ID,
    ideaId: FK(false),
    reviewerId: FK(false),
    reviewerName: { type: DataTypes.TEXT },
    reviewerRole: { type: DataTypes.TEXT },
    action: oneOf(['move_to_under_review', 'approve', 'reject', 'request_revision', 'park']),
    comments: text('comments', { allowNull: false, trim: true, defaultValue: '' }),
    revisionItems: textArray(),
    previousStatus: { type: DataTypes.TEXT },
    newStatus: { type: DataTypes.TEXT },
    aiScoreAtDecision: num(),
  },
  { sequelize, modelName: 'Review', tableName: 'reviews' }
);

module.exports = Review;
