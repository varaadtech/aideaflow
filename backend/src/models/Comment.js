const { BaseModel, sequelize, ID, FK, text, oneOf } = require('./base');

class Comment extends BaseModel {}

Comment.init(
  {
    id: ID,
    ideaId: FK(false),
    authorId: FK(false),
    parentId: FK(),
    body: text('body', { allowNull: false, trim: true, validate: { len: { args: [1, 4000], msg: 'Comment must be 1–4000 characters' } } }),
    kind: oneOf(['discussion', 'revision_response', 'review_note'], { defaultValue: 'discussion' }),
  },
  { sequelize, modelName: 'Comment', tableName: 'comments' }
);

module.exports = Comment;
