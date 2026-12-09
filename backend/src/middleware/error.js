const { ApiError } = require('../utils/errors');

function notFound(req, res, next) {
  next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
}

// Maps PostgreSQL / Sequelize errors to the same responses the API gave with MongoDB.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let status = err.status || 500;
  let message = err.message || 'Internal server error';
  let details = err.details;
  const pgCode = err.parent && err.parent.code;
  if (err.name === 'SequelizeValidationError') {
    status = 400;
    message = 'Validation failed';
    details = Object.fromEntries(err.errors.map((e) => [e.path, e.message]));
  } else if (err.name === 'SequelizeUniqueConstraintError') {
    status = 409;
    message = `Duplicate value for ${Object.keys(err.fields || {}).map((f) => f.replace(/_code$/, 'Id')).join(', ')}`;
  } else if (pgCode === '22P02' || pgCode === '22007' || pgCode === '22008') {
    status = 400; // malformed uuid / date in a path or body parameter
    message = 'Invalid id or value';
  } else if (pgCode === '23503') {
    status = 400;
    message = 'A referenced record does not exist';
  } else if (pgCode === '23514' || pgCode === '23502') {
    status = 400;
    message = 'Validation failed';
    details = err.parent.column ? { [err.parent.column]: err.parent.message } : undefined;
  }
  if (status >= 500) console.error(err);
  res.status(status).json({ success: false, message, details });
}

module.exports = { notFound, errorHandler };
