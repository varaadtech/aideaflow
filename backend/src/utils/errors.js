class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
  static badRequest(msg, details) { return new ApiError(400, msg, details); }
  static unauthorized(msg = 'Authentication required') { return new ApiError(401, msg); }
  static forbidden(msg = 'You do not have permission to perform this action') { return new ApiError(403, msg); }
  static notFound(msg = 'Resource not found') { return new ApiError(404, msg); }
  static conflict(msg) { return new ApiError(409, msg); }
}

// Wrap async route handlers so rejected promises reach the error middleware
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Simple declarative validator: rules = { field: { required, type, min, max, enum, maxLength } }
function validate(body, rules) {
  const errors = {};
  for (const [field, r] of Object.entries(rules)) {
    const v = body[field];
    const empty = v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
    if (r.required && empty) { errors[field] = `${r.label || field} is required`; continue; }
    if (empty) continue;
    if (r.type === 'string' && typeof v !== 'string') errors[field] = `${r.label || field} must be text`;
    else if (r.type === 'number' && (typeof v !== 'number' && isNaN(Number(v)))) errors[field] = `${r.label || field} must be a number`;
    else if (r.type === 'array' && !Array.isArray(v)) errors[field] = `${r.label || field} must be a list`;
    else if (r.enum && !r.enum.includes(v)) errors[field] = `${r.label || field} must be one of: ${r.enum.join(', ')}`;
    else if (r.minLength && String(v).trim().length < r.minLength) errors[field] = `${r.label || field} must be at least ${r.minLength} characters`;
    else if (r.maxLength && String(v).length > r.maxLength) errors[field] = `${r.label || field} must be at most ${r.maxLength} characters`;
    else if (r.pattern && !r.pattern.test(String(v))) errors[field] = r.patternMessage || `${r.label || field} is invalid`;
  }
  if (Object.keys(errors).length) throw ApiError.badRequest('Validation failed', errors);
}

module.exports = { ApiError, asyncHandler, validate };

module.exports.escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Record ids are UUIDs (PostgreSQL). Used where an id or a human code (IDEA-001) may be passed.
const UUID_RX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
module.exports.isId = (v) => v !== null && v !== undefined && UUID_RX.test(String(v));
// Escapes LIKE/ILIKE wildcards so user input matches literally.
module.exports.escapeLike = (s) => String(s).replace(/[\\%_]/g, '\\$&');
