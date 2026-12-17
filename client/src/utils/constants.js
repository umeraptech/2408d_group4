export const ROLES = ['admin', 'staff', 'guest'];
export const STAFF_ROLES = ['manager', 'receptionist', 'housekeeping', 'maintenance'];

export const ROOM_STATUSES = ['available', 'occupied', 'cleaning', 'maintenance', 'reserved'];
export const RESERVATION_STATUSES = ['pending', 'confirmed', 'checked_in', 'checked_out', 'cancelled', 'no_show'];
export const INVOICE_STATUSES = ['draft', 'issued', 'paid', 'partial', 'overdue', 'cancelled'];
export const HOUSEKEEPING_STATUSES = ['pending', 'assigned', 'in_progress', 'completed', 'skipped'];
export const MAINTENANCE_STATUSES = ['open', 'in_progress', 'resolved', 'unresolved'];
export const PRIORITIES = ['low', 'medium', 'high', 'urgent'];
export const BOOKING_SOURCES = ['website', 'google', 'booking.com', 'expedia', 'agent', 'walk_in'];

export const homeRouteForUser = (user) => {
  if (!user) return '/login';
  if (user.role === 'guest') return '/guest';
  if (user.role === 'admin') return '/dashboard';
  if (user.role === 'staff') {
    if (user.staffRole === 'manager') return '/dashboard';
    if (user.staffRole === 'receptionist') return '/dashboard/reservations';
    if (user.staffRole === 'housekeeping') return '/dashboard/housekeeping';
    if (user.staffRole === 'maintenance') return '/dashboard/maintenance';
  }
  return '/dashboard';
};
