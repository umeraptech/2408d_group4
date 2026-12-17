const { authorize, authorizeStaff } = require('./auth');

module.exports = { authorize, authorizeStaff, rbac: authorize };
