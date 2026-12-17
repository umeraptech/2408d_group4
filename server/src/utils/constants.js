const ROLES = {
  ADMIN: 'admin',
  STAFF: 'staff',
  GUEST: 'guest',
};

const STAFF_ROLES = ['manager', 'receptionist', 'housekeeping', 'maintenance'];
const USER_ROLES = ['admin', 'staff', 'guest'];
const USER_STATUSES = ['active', 'inactive', 'suspended'];
const MEMBERSHIP_TIERS = ['silver', 'gold', 'platinum'];

const PAGINATION = { defaultPage: 1, defaultLimit: 20, maxLimit: 100 };

module.exports = { ROLES, STAFF_ROLES, USER_ROLES, USER_STATUSES, MEMBERSHIP_TIERS, PAGINATION };
