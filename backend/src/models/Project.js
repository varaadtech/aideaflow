const { BaseModel, sequelize, ID, FK, text, textArray, date, oneOf } = require('./base');

class Project extends BaseModel {}

Project.init(
  {
    id: ID,
    name: text('name', { allowNull: false, trim: true, validate: { len: { args: [1, 120], msg: 'Project name must be 1–120 characters' } } }),
    code: text('code', { allowNull: false, unique: true, trim: true, upper: true }),
    description: text('description', { allowNull: false, trim: true, defaultValue: '' }),
    department: text('department', { allowNull: false, trim: true, defaultValue: 'General' }),
    ownerId: FK(),
    startDate: date(),
    endDate: date(),
    status: oneOf(['active', 'on_hold', 'completed', 'archived'], { defaultValue: 'active' }),
    strategicGoals: textArray(), // used by the AI strategic-alignment criterion
    color: text('color', { allowNull: false, defaultValue: 'indigo' }),
  },
  { sequelize, modelName: 'Project', tableName: 'projects' }
);

module.exports = Project;
