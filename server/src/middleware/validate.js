const { ApiError } = require('../utils/errors');

function cleanMessage(message) {
  // Joi messages look like `"guest.firstName" is required` — strip the
  // surrounding quotes from the leading field token only.
  return String(message).replace(/^"([^"]+)"\s*/, '$1 ');
}

function assignSource(req, source, value) {
  try {
    req[source] = value;
  } catch (_) {
    // Express 5 exposes req.query as a read-only getter; mutate in place.
    const current = req[source] || {};
    Object.keys(current).forEach((key) => delete current[key]);
    Object.assign(current, value);
  }
}

/**
 * Validate a request source against a Joi schema.
 *
 * Legacy form:  validate(schema, 'body' | 'query' | 'params')
 * Object form:  validate({ body: schema, query: schema, params: schema })
 * In the object form the first failing source (body → query → params) wins.
 */
function validate(schemaOrMap, source = 'body') {
  const map =
    schemaOrMap && typeof schemaOrMap.validate === 'function'
      ? { [source]: schemaOrMap }
      : schemaOrMap || {};

  return (req, res, next) => {
    for (const src of ['body', 'query', 'params']) {
      const schema = map[src];
      if (!schema) continue;
      const { error, value } = schema.validate(req[src], {
        abortEarly: false,
        stripUnknown: true,
      });
      if (error) {
        const errors = error.details.map((d) => ({
          field: d.path.join('.'),
          message: cleanMessage(d.message),
        }));
        return next(new ApiError(400, 'Validation failed', errors));
      }
      assignSource(req, src, value);
    }
    return next();
  };
}

module.exports = { validate };
