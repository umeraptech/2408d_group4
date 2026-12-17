const { ApiError } = require('../utils/errors');
const { logger } = require('../config/logger');

function notFound(req, res, next) {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

function errorHandler(err, req, res, next) {
  let status = err.statusCode || err.status || 500;
  let message = err.message || 'Internal Server Error';
  let errors = err.errors;

  if (err instanceof ApiError) {
    status = err.statusCode;
    message = err.message;
  } else if (err.name === 'CastError') {
    status = 400;
    message = `Invalid ${err.path}: ${err.value}`;
  } else if (err.name === 'ValidationError') {
    status = 400;
    message = 'Validation failed';
    errors = Object.values(err.errors || {}).map((e) => ({
      field: e.path,
      message: e.message,
    }));
  } else if (err.code === 11000) {
    status = 409;
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    message = `Duplicate value for ${field}`;
    errors = [{ field, message }];
  } else if (err.name === 'JsonWebTokenError') {
    status = 401;
    message = 'Invalid token';
  } else if (err.name === 'TokenExpiredError') {
    status = 401;
    message = 'Token expired';
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'Payload too large';
  } else if (err.name === 'MulterError') {
    status = 400;
    message =
      err.code === 'LIMIT_FILE_SIZE' ? 'File must be 10MB or smaller' : `Upload error: ${err.message}`;
  } else if (err instanceof SyntaxError && 'body' in err) {
    status = 400;
    message = 'Invalid JSON in request body';
  }

  if (status >= 500) {
    logger.error(err.stack || err.message);
  } else {
    logger.warn(`${req.method} ${req.originalUrl} -> ${status}: ${message}`);
  }

  const body = { success: false, status, message };
  if (errors) body.errors = errors;
  // Domain extras (e.g. alternative-room suggestions on a 409 booking conflict).
  if (err.suggestions) body.suggestions = err.suggestions;
  if (process.env.NODE_ENV !== 'production' && status >= 500 && err.stack) {
    body.stack = err.stack;
  }

  return res.status(status).json(body);
}

module.exports = { notFound, errorHandler };
