const { DataTypes } = require('sequelize');
const { BaseModel, sequelize } = require('./base');

// One row per (project, user): role 'employee' or 'reviewer'.
// Replaces Project.employees / Project.reviewers and User.assignedProjects from the MongoDB schema.
class ProjectMember extends BaseModel {}

ProjectMember.init(
  {
    projectId: { type: DataTypes.UUID, primaryKey: true },
    userId: { type: DataTypes.UUID, primaryKey: true },
    role: { type: DataTypes.TEXT, allowNull: false, validate: { isIn: [['employee', 'reviewer']] } },
  },
  { sequelize, modelName: 'ProjectMember', tableName: 'project_members', updatedAt: false }
);

module.exports = ProjectMember;
