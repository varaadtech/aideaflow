const { BaseModel, sequelize, DataTypes, ID, FK, text, oneOf } = require('./base');

// Was the embedded Idea.mergeProposals[] array: { idea, proposedBy, note, status, at }.
class MergeProposal extends BaseModel {}
MergeProposal.hidden = ['parentId'];

MergeProposal.init(
  {
    id: ID,
    parentId: { ...FK(false), field: 'idea_id' },
    relatedIdeaId: FK(false), // exposed as `idea`
    proposedById: FK(),
    note: text('note', { allowNull: false, defaultValue: '' }),
    status: oneOf(['proposed', 'accepted', 'declined'], { defaultValue: 'proposed' }),
    at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { sequelize, modelName: 'MergeProposal', tableName: 'idea_merge_proposals', timestamps: false }
);

module.exports = MergeProposal;
