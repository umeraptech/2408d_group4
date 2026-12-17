import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { homeRouteForUser } from '../utils/constants';
import { canAccessRoute } from '../utils/routePermissions';
import Spinner from '../components/common/Spinner';

/**
 * Role guard supporting both top-level roles, staff sub-roles, and centralized
 * route permissions. Works both as a layout route (<Outlet />) and wrapper (children).
 */
export default function RoleRoute({ roles = [], staffRoles = [], children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <Spinner fullPage />;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;

  if (!canAccessRoute(location.pathname, user)) {
    return <Navigate to="/403" replace />;
  }

  const allowedByRole = roles.length ? roles.includes(user.role) : true;
  const allowedByStaffRole = user.role === 'staff' && staffRoles.includes(user.staffRole);

  if (roles.length && !allowedByRole && !allowedByStaffRole) {
    return staffRoles.length || location.pathname.startsWith('/dashboard')
      ? <Navigate to="/403" replace />
      : <Navigate to={homeRouteForUser(user)} replace />;
  }

  return children || <Outlet />;
}
