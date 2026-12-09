const bcrypt = require('bcryptjs');
const { BaseModel, sequelize, ID, text, textArray, bool, date, oneOf } = require('./base');
const { ROLES } = require('../utils/constants');

class User extends BaseModel {
  comparePassword(candidate) {
    return bcrypt.compare(candidate, this.getDataValue('password'));
  }

  toSafeJSON() {
    return this.toJSON();
  }
}
User.hidden = ['password'];

User.init(
  {
    id: ID,
    name: text('name', { allowNull: false, trim: true, validate: { len: { args: [1, 120], msg: 'Name must be 1–120 characters' } } }),
    username: text('username', { allowNull: false, unique: true, trim: true, lower: true, validate: { is: { args: /^[a-z0-9._-]{3,40}$/, msg: 'Username: 3–40 letters, numbers, dots, dashes' } } }),
    email: text('email', { allowNull: false, unique: true, trim: true, lower: true, validate: { is: { args: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, msg: 'Enter a valid email' } } }),
    password: text('password', { allowNull: false, validate: { len: { args: [8, 200], msg: 'Password must be at least 8 characters' } } }),
    role: oneOf(ROLES, { defaultValue: 'employee' }),
    department: text('department', { allowNull: false, trim: true, defaultValue: 'General' }),
    title: text('title', { allowNull: false, trim: true, defaultValue: '' }),
    isActive: bool(true),
    permissions: textArray(), // optional fine-grained extras, e.g. "implementation:manage"
    lastLoginAt: date(),
  },
  {
    sequelize,
    modelName: 'User',
    tableName: 'users',
    // Like Mongoose `select: false`: the hash is only loaded via User.scope('withPassword').
    defaultScope: { attributes: { exclude: ['password'] } },
    scopes: { withPassword: {} },
    hooks: {
      beforeSave: async (user) => {
        if (user.changed('password')) user.setDataValue('password', await bcrypt.hash(user.getDataValue('password'), 10));
      },
    },
  }
);

module.exports = User;
