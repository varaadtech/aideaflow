const { BaseModel, sequelize, DataTypes, ID, FK, text, bool } = require('./base');

class Notification extends BaseModel {}

Notification.init(
  {
    id: ID,
    userId: FK(false),
    type: text('type', { allowNull: false }), // idea_submitted, review_comment, revision_requested, ...
    title: text('title', { allowNull: false }),
    message: text('message', { allowNull: false, defaultValue: '' }),
    link: { type: DataTypes.TEXT }, // frontend route
    ideaId: FK(),
    projectId: FK(),
    read: bool(false),
  },
  { sequelize, modelName: 'Notification', tableName: 'notifications' }
);

module.exports = Notification;
