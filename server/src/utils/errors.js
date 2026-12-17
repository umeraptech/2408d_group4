class ApiError extends Error {
  constructor(status, message, errors) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = status;
    this.status = status;
    this.success = false;
    if (errors) this.errors = errors;
    if (Error.captureStackTrace) Error.captureStackTrace(this, this.constructor);
  }
}

function asyncHandler(fn) {
  return function wrapped(req, res, next) {
    return Promise.resolve(fn(req, res, next)).catch(next);
  };
}

// Convenience factories (kept additive — existing `new ApiError(...)` usage unchanged).
const badRequest = (message = 'Bad request', errors) => new ApiError(400, message, errors);
const unauthorized = (message = 'Authentication required') => new ApiError(401, message);
const forbidden = (message = 'You do not have permission to perform this action') =>
  new ApiError(403, message);
const notFoundError = (message = 'Resource not found') => new ApiError(404, message);
const conflict = (message = 'Conflict', errors) => new ApiError(409, message, errors);

module.exports = {
  ApiError,
  asyncHandler,
  badRequest,
  unauthorized,
  forbidden,
  notFound: notFoundError,
  conflict,
};
