import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const authState = { value: { user: null, isAuthenticated: false, loading: false, hasRole: () => false } };

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => authState.value,
}));

// Import after the mock is registered.
const { default: ProtectedRoute } = await import('../guards/ProtectedRoute');
const { default: RoleRoute } = await import('../guards/RoleRoute');
const { default: EmailVerifiedRoute } = await import('../guards/EmailVerifiedRoute');
const { canAccessRoute } = await import('../utils/routePermissions');

function renderGuarded(element, path = '/private') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<p>Login page</p>} />
        <Route path="/guest" element={<p>Guest home</p>} />
        <Route path="/dashboard" element={<p>Dashboard home</p>} />
        <Route path="/verify-email" element={<p>Verify page</p>} />
        <Route path="/403" element={<p>Forbidden page</p>} />
        <Route element={element}>
          <Route path="/private" element={<p>Private content</p>} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

function setAuth(overrides) {
  authState.value = {
    user: null,
    isAuthenticated: false,
    loading: false,
    hasRole: () => false,
    ...overrides,
  };
}

describe('ProtectedRoute', () => {
  beforeEach(() => setAuth({}));

  it('redirects anonymous users to /login', () => {
    renderGuarded(<ProtectedRoute />);
    expect(screen.getByText('Login page')).toBeInTheDocument();
  });

  it('shows a spinner while auth is loading', () => {
    setAuth({ loading: true });
    renderGuarded(<ProtectedRoute />);
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('renders the protected content for signed-in users', () => {
    setAuth({ isAuthenticated: true, user: { role: 'guest' } });
    renderGuarded(<ProtectedRoute />);
    expect(screen.getByText('Private content')).toBeInTheDocument();
  });
});

describe('RoleRoute', () => {
  it('permits a matching role', () => {
    setAuth({ isAuthenticated: true, user: { role: 'guest' }, hasRole: (...r) => r.includes('guest') });
    renderGuarded(<RoleRoute roles={['guest']} />);
    expect(screen.getByText('Private content')).toBeInTheDocument();
  });

  it('redirects a non-matching role to their home route', () => {
    setAuth({ isAuthenticated: true, user: { role: 'staff' }, hasRole: () => false });
    renderGuarded(<RoleRoute roles={['guest']} />);
    expect(screen.getByText('Dashboard home')).toBeInTheDocument();
  });

  it('permits a staff sub-role listed in staffRoles', () => {
    setAuth({ isAuthenticated: true, user: { role: 'staff', staffRole: 'housekeeping' } });
    renderGuarded(<RoleRoute roles={['admin']} staffRoles={['manager', 'housekeeping']} />);
    expect(screen.getByText('Private content')).toBeInTheDocument();
  });

  it('redirects a non-listed staff sub-role to /403', () => {
    setAuth({ isAuthenticated: true, user: { role: 'staff', staffRole: 'maintenance' } });
    renderGuarded(<RoleRoute roles={['admin']} staffRoles={['manager', 'housekeeping']} />);
    expect(screen.getByText('Forbidden page')).toBeInTheDocument();
  });
});

describe('EmailVerifiedRoute', () => {
  it('blocks unverified guests with a verification prompt', () => {
    setAuth({ user: { role: 'guest', isEmailVerified: false, email: 'g@example.com' } });
    renderGuarded(<EmailVerifiedRoute />);
    expect(screen.getByText(/Please verify your email/i)).toBeInTheDocument();
    expect(screen.getByText(/g@example.com/)).toBeInTheDocument();
  });

  it('allows verified guests through', () => {
    setAuth({ user: { role: 'guest', isEmailVerified: true, email: 'g@example.com' } });
    renderGuarded(<EmailVerifiedRoute />);
    expect(screen.getByText('Private content')).toBeInTheDocument();
  });
});

describe('canAccessRoute URL guards (Section 14G)', () => {
  const housekeeper = { role: 'staff', staffRole: 'housekeeping' };
  const receptionist = { role: 'staff', staffRole: 'receptionist' };
  const maintenance = { role: 'staff', staffRole: 'maintenance' };
  const manager = { role: 'staff', staffRole: 'manager' };
  const admin = { role: 'admin' };

  it('blocks housekeeper from hidden dashboard routes and allows housekeeping + service-requests', () => {
    const blocked = [
      '/dashboard',
      '/dashboard/reservations',
      '/dashboard/rooms',
      '/dashboard/guests',
      '/dashboard/staff',
      '/dashboard/billing',
      '/dashboard/maintenance',
      '/dashboard/feedback',
      '/dashboard/news',
      '/dashboard/reports',
      '/dashboard/settings',
    ];
    blocked.forEach((p) => expect(canAccessRoute(p, housekeeper)).toBe(false));
    expect(canAccessRoute('/dashboard/housekeeping', housekeeper)).toBe(true);
    expect(canAccessRoute('/dashboard/service-requests', housekeeper)).toBe(true);
  });

  it('blocks receptionist from hidden routes and allows front-desk routes', () => {
    const blocked = [
      '/dashboard',
      '/dashboard/staff',
      '/dashboard/housekeeping',
      '/dashboard/maintenance',
      '/dashboard/feedback',
      '/dashboard/news',
      '/dashboard/reports',
      '/dashboard/settings',
    ];
    blocked.forEach((p) => expect(canAccessRoute(p, receptionist)).toBe(false));
    const allowed = [
      '/dashboard/reservations',
      '/dashboard/rooms',
      '/dashboard/guests',
      '/dashboard/billing',
      '/dashboard/service-requests',
    ];
    allowed.forEach((p) => expect(canAccessRoute(p, receptionist)).toBe(true));
  });

  it('blocks maintenance from hidden routes and allows maintenance + service-requests', () => {
    const blocked = [
      '/dashboard',
      '/dashboard/reservations',
      '/dashboard/rooms',
      '/dashboard/guests',
      '/dashboard/staff',
      '/dashboard/billing',
      '/dashboard/housekeeping',
      '/dashboard/feedback',
      '/dashboard/news',
      '/dashboard/reports',
      '/dashboard/settings',
    ];
    blocked.forEach((p) => expect(canAccessRoute(p, maintenance)).toBe(false));
    expect(canAccessRoute('/dashboard/maintenance', maintenance)).toBe(true);
    expect(canAccessRoute('/dashboard/service-requests', maintenance)).toBe(true);
  });

  it('blocks manager from staff, reports, settings and allows operational routes', () => {
    ['/dashboard/staff', '/dashboard/reports', '/dashboard/settings'].forEach((p) =>
      expect(canAccessRoute(p, manager)).toBe(false)
    );
    [
      '/dashboard',
      '/dashboard/reservations',
      '/dashboard/rooms',
      '/dashboard/guests',
      '/dashboard/billing',
      '/dashboard/housekeeping',
      '/dashboard/maintenance',
      '/dashboard/service-requests',
      '/dashboard/feedback',
      '/dashboard/news',
    ].forEach((p) => expect(canAccessRoute(p, manager)).toBe(true));
  });

  it('allows admin everywhere', () => {
    expect(canAccessRoute('/dashboard/settings', admin)).toBe(true);
    expect(canAccessRoute('/dashboard/reports', admin)).toBe(true);
    expect(canAccessRoute('/dashboard/staff', admin)).toBe(true);
  });
});
