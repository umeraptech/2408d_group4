import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useAuth } from '../../hooks/useAuth';
import { useNotifications } from '../../hooks/useNotifications';
import { useSocket } from '../../hooks/useSocket';
import { reservationApi } from '../../api/reservation.api';
import { housekeepingApi } from '../../api/housekeeping.api';
import { notificationApi } from '../../api/notification.api';
import { canAccessRoute } from '../../utils/routePermissions';
import { formatDateTime, fullName, initials } from '../../utils/format';
import Avatar from '../common/Avatar';

const NAV_SECTIONS = [
  {
    title: 'MAIN',
    links: [
      { to: '/dashboard', label: 'Dashboard', icon: 'bi-speedometer2', end: true, roles: ['admin'], staffRoles: ['manager'] },
      { to: '/dashboard/reservations', label: 'Reservations', icon: 'bi-calendar-check', badgeKey: 'reservations', roles: ['admin'], staffRoles: ['manager', 'receptionist'] },
      { to: '/dashboard/rooms', label: 'Rooms', icon: 'bi-door-closed', roles: ['admin'], staffRoles: ['manager'] },
    ],
  },
  {
    title: 'MANAGEMENT',
    links: [
      { to: '/dashboard/guests', label: 'Guests', icon: 'bi-people', roles: ['admin'], staffRoles: ['manager'] },
      { to: '/dashboard/staff', label: 'Staff', icon: 'bi-person-badge', roles: ['admin'] },
      { to: '/dashboard/billing', label: 'Billing & Invoices', icon: 'bi-receipt', roles: ['admin'], staffRoles: ['manager'] },
    ],
  },
  {
    title: 'OPERATIONS',
    links: [
      { to: '/dashboard/housekeeping', label: 'Housekeeping', icon: 'bi-brush', badgeKey: 'housekeeping', roles: ['admin'], staffRoles: ['manager', 'housekeeping'] },
      { to: '/dashboard/maintenance', label: 'Maintenance', icon: 'bi-tools', badgeKey: 'maintenance', roles: ['admin'], staffRoles: ['manager', 'maintenance'] },
      { to: '/dashboard/service-requests', label: 'Service Requests', icon: 'bi-bell', roles: ['admin', 'staff'] },
      { to: '/dashboard/feedback', label: 'Feedback', icon: 'bi-star', roles: ['admin'], staffRoles: ['manager'] },
      { to: '/dashboard/news', label: 'News & Events', icon: 'bi-newspaper', roles: ['admin'], staffRoles: ['manager'] },
    ],
  },
  {
    title: 'INSIGHTS',
    links: [
      { to: '/dashboard/reports', label: 'Reports', icon: 'bi-bar-chart-line', roles: ['admin'] },
      { to: '/dashboard/settings', label: 'Settings', icon: 'bi-gear', roles: ['admin'] },
    ],
  },
];

function canSeeLink(link, user) {
  if (!user) return false;
  if ((link.roles || []).includes(user.role)) return true;
  return user.role === 'staff' && (link.staffRoles || []).includes(user.staffRole);
}

function getNavItems(user) {
  return NAV_SECTIONS
    .map((section) => ({ ...section, links: section.links.filter((link) => canSeeLink(link, user)) }))
    .filter((section) => section.links.length > 0);
}

const PAGE_TITLES = {
  '/dashboard': ['Dashboard', 'Hotel overview & KPIs'],
  '/dashboard/reservations': ['Reservations', 'Bookings, check-ins and check-outs'],
  '/dashboard/rooms': ['Rooms', 'Inventory and room types'],
  '/dashboard/guests': ['Guests', 'Guest accounts'],
  '/dashboard/staff': ['Staff', 'Team members and roles'],
  '/dashboard/billing': ['Billing & Invoices', 'Invoices and payments'],
  '/dashboard/housekeeping': ['Housekeeping', 'Cleaning tasks and team workload'],
  '/dashboard/maintenance': ['Maintenance', 'Requests and resolutions'],
  '/dashboard/service-requests': ['Service Requests', 'Guest in-stay requests'],
  '/dashboard/feedback': ['Feedback', 'Guest reviews and ratings'],
  '/dashboard/news': ['News & Events', 'Articles, events and announcements'],
  '/dashboard/reports': ['Reports', 'Revenue, occupancy and demand'],
  '/dashboard/settings': ['Settings', 'Property, taxes and integrations'],
};

export default function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const { user, logout, isAdmin } = useAuth();
  const { notifications, unreadCount } = useNotifications();
  const { subscribe } = useSocket();
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    document.body.classList.add('dashboard-body');
    return () => document.body.classList.remove('dashboard-body');
  }, []);

  useEffect(() => {
    setSidebarOpen(false);
    setBellOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (user && !canAccessRoute(location.pathname, user)) {
      navigate('/403', { replace: true });
    }
  }, [location.pathname, user, navigate]);

  useEffect(
    () =>
      subscribe('dashboard:update', () => {
        queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      }),
    [subscribe, queryClient]
  );

  const navSections = getNavItems(user);
  const canSeeReservations = navSections.some((s) => s.links.some((l) => l.to === '/dashboard/reservations'));
  const canSeeHousekeeping = navSections.some((s) => s.links.some((l) => l.to === '/dashboard/housekeeping'));

  const { data: todayData } = useQuery({
    queryKey: ['reservations-today-count'],
    queryFn: () => reservationApi.today(),
    enabled: canSeeReservations,
    staleTime: 60_000,
  });
  const { data: hkStats } = useQuery({
    queryKey: ['housekeeping-stats-badge'],
    queryFn: () => housekeepingApi.stats(),
    enabled: canSeeHousekeeping,
    staleTime: 60_000,
  });

  const badges = {
    reservations: todayData?.arrivals?.length || 0,
    housekeeping: hkStats ? (hkStats.pending || 0) + (hkStats.inProgress || 0) : 0,
    maintenance: 0,
  };

  const [pageTitle, pageSub] = PAGE_TITLES[location.pathname] || ['Dashboard', 'Hotel overview & KPIs'];

  const handleLogout = async () => {
    await logout();
    toast.success('Signed out');
    navigate('/login');
  };

  const markAllRead = async () => {
    await notificationApi.markAllRead();
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
    queryClient.invalidateQueries({ queryKey: ['notifications-unread'] });
  };

  return (
    <>
      <aside className={`ls-sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="ls-brand">
          <Link to="/"><img src="/img/logo_sticky.svg" height="40" alt="LuxuryStay" /></Link>
        </div>
        <nav className="ls-nav">
          {navSections.map((section) => (
            <div key={section.title}>
              <div className="ls-nav-section">{section.title}</div>
              {section.links.map((link) => (
                  <NavLink
                    key={link.to}
                    to={link.to}
                    end={link.end}
                    className={({ isActive }) => (isActive ? 'active' : undefined)}
                  >
                    <i className={`bi ${link.icon}`} />
                    {link.label}
                    {link.badgeKey && badges[link.badgeKey] > 0 ? (
                      <span className="badge">{badges[link.badgeKey]}</span>
                    ) : null}
                  </NavLink>
                ))}
            </div>
          ))}
        </nav>
        <div className="ls-side-foot">
          <i className="bi bi-shield-check" /> Role-based access control<br />
          &copy; {new Date().getFullYear()} LuxuryStay HMS
        </div>
      </aside>
      <div className="ls-sidebar-overlay" onClick={() => setSidebarOpen(false)} />

      <header className="ls-topbar">
        <button className="ls-burger" type="button" aria-label="Toggle sidebar" onClick={() => setSidebarOpen((v) => !v)}>
          <i className="bi bi-list" />
        </button>
        <div className="ls-page-title">
          {pageTitle}
          <small>{pageSub}</small>
        </div>
        <div className="ls-search">
          <i className="bi bi-search" />
          <input type="text" placeholder="Search guests, rooms, bookings..." aria-label="Search" />
        </div>
        <div style={{ position: 'relative' }}>
          <button className="ls-icon-btn" type="button" aria-label="Notifications" onClick={() => setBellOpen((v) => !v)}>
            <i className="bi bi-bell" />
            {unreadCount > 0 ? <span className="dot" /> : null}
          </button>
          {bellOpen ? (
            <div
              className="ls-card"
              style={{ position: 'absolute', right: 0, top: 'calc(100% + 10px)', width: 340, zIndex: 1200, maxHeight: 420, overflowY: 'auto' }}
            >
              <div className="ls-card-head">
                <h3>Notifications</h3>
                <button type="button" className="ls-btn ghost sm" onClick={markAllRead}>Mark all read</button>
              </div>
              {notifications.length === 0 ? (
                <p style={{ fontSize: 13, color: '#8a8f99', margin: 0 }}>No notifications yet.</p>
              ) : (
                notifications.map((n) => (
                  <div key={n._id} style={{ padding: '10px 0', borderBottom: '1px solid #f0eee8', opacity: n.isRead ? 0.6 : 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{n.title}</div>
                    <div style={{ fontSize: 12, color: '#8a8f99' }}>{n.message}</div>
                    <div style={{ fontSize: 11, color: '#b6bac2' }}>{formatDateTime(n.createdAt)}</div>
                  </div>
                ))
              )}
            </div>
          ) : null}
        </div>
        <div className="ls-user">
          <Avatar name={fullName(user)} />
          <div>
            <div className="u-name">{fullName(user)}</div>
            <div className="u-role">{user?.role === 'admin' ? 'Administrator' : user?.staffRole || user?.role}</div>
          </div>
          <button type="button" className="ls-icon-btn" aria-label="Sign out" title={`Signed in as ${user?.email || ''}`} onClick={handleLogout} style={{ marginLeft: 6 }}>
            <i className="bi bi-box-arrow-right" style={{ fontSize: 14 }} />
          </button>
        </div>
      </header>

      <main className="ls-main" id="main-content" tabIndex={-1}>
        <div className="ls-content">
          <Outlet />
        </div>
      </main>
    </>
  );
}

export function userInitials(user) {
  return initials(fullName(user));
}
