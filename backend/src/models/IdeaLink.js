const { BaseModel, sequelize, DataTypes, ID, FK } = require('./base');

// Was the embedded Idea.linkedIdeas[] array: { idea, relation, linkedAt }.
class IdeaLink extends BaseModel {}
IdeaLink.hidden = ['parentId'];

IdeaLink.init(
  {
    id: ID,
    parentId: { ...FK(false), field: 'idea_id' }, // the idea that owns the link
    relatedIdeaId: FK(false), // exposed as `idea`
    relation: { type: DataTypes.TEXT },
    linkedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { sequelize, modelName: 'IdeaLink', tableName: 'idea_links', timestamps: false }
);

module.exports = IdeaLink;
