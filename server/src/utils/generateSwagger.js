const fs = require('fs');
const path = require('path');
const swaggerJsdoc = require('swagger-jsdoc');

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'LuxuryStay Hospitality API',
      version: '1.0.0',
      description:
        'Hotel Management System API. Authenticate with a Bearer JWT ' +
        '(15m access token) or the httpOnly `accessToken` cookie. ' +
        'Interactive docs: GET /api/docs.',
    },
    servers: [{ url: `http://localhost:${process.env.PORT || 5000}` }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
    },
    security: [{ bearerAuth: [] }],
    tags: [
      { name: 'Auth' },
      { name: 'Users' },
      { name: 'Rooms' },
      { name: 'Reservations' },
      { name: 'Invoices' },
      { name: 'Services' },
      { name: 'Feedback' },
      { name: 'ServiceRequests' },
      { name: 'Settings' },
      { name: 'Notifications' },
      { name: 'AuditLogs' },
      { name: 'Housekeeping' },
      { name: 'Maintenance' },
      { name: 'Reports' },
    ],
  },
  // Forward slashes required: swagger-jsdoc's glob chokes on Windows backslashes.
  apis: [path.join(__dirname, '../routes/*.js').split(path.sep).join('/')],
};

const spec = swaggerJsdoc(options);
const outPath = path.join(__dirname, '../../swagger.json');
fs.writeFileSync(outPath, JSON.stringify(spec, null, 2));
console.log(`Swagger spec written to ${outPath} (${Object.keys(spec.paths || {}).length} paths)`);

module.exports = spec;
