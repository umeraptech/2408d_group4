export const ROUTE_PERMISSIONS = {
  '/dashboard': {
    roles: ['admin', 'staff'],
    staffRoles: ['manager'],
  },
  '/dashboard/reservations': {
    roles: ['admin', 'staff'],
    staffRoles: ['manager', 'receptionist'],
  },
  '/dashboard/rooms': {
    roles: ['admin', 'staff'],
    staffRoles: ['manager', 'receptionist'],
  },
  '/dashboard/guests': {
    roles: ['admin', 'staff'],
    staffRoles: ['manager', 'receptionist'],
  },
  '/dashboard/staff': {
    roles: ['admin'],
    staffRoles: [],
  },
  '/dashboard/billing': {
    roles: ['admin', 'staff'],
    staffRoles: ['manager', 'receptionist'],
  },
  '/dashboard/housekeeping': {
    roles: ['admin', 'staff'],
    staffRoles: ['manager', 'housekeeping'],
  },
  '/dashboard/maintenance': {
    roles: ['admin', 'staff'],
    staffRoles: ['manager', 'maintenance'],
  },
  '/dashboard/service-requests': {
    roles: ['admin', 'staff'],
    staffRoles: ['manager', 'receptionist', 'housekeeping', 'maintenance'],
  },
  '/dashboard/feedback': {
    roles: ['admin', 'staff'],
    staffRoles: ['manager'],
  },
  '/dashboard/news': {
    roles: ['admin', 'staff'],
    staffRoles: ['manager'],
  },
  '/dashboard/reports': {
    roles: ['admin'],
    staffRoles: [],
  },
  '/dashboard/settings': {
    roles: ['admin'],
    staffRoles: [],
  },
};

export function canAccessRoute(pathname, user) {
  const segments = String(pathname || '').split('/').filter(Boolean);
  const baseRoute = segments.length ? `/${segments.slice(0, 2).join('/')}` : '/';
  const perm = ROUTE_PERMISSIONS[baseRoute];
  if (!perm) return true;

  if (!user) return false;
  if (!perm.roles.includes(user.role)) return false;

  if (user.role === 'staff') {
    if (!perm.staffRoles.length || !perm.staffRoles.includes(user.staffRole)) {
      return false;
    }
  }

  return true;
}
