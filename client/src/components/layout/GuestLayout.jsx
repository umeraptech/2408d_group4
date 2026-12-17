import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../../hooks/useAuth';
import { useNotifications } from '../../hooks/useNotifications';
import { fullName } from '../../utils/format';
import Avatar from '../common/Avatar';

const LINKS = [
  { to: '/guest', label: 'My Dashboard', icon: 'bi-house-heart', end: true },
  { to: '/guest/bookings', label: 'Bookings & Stays', icon: 'bi-calendar-range' },
  { to: '/guest/feedback', label: 'Leave Feedback', icon: 'bi-star' },
  { to: '/guest/profile', label: 'Profile', icon: 'bi-person-circle' },
  { to: '/guest/upgrade', label: 'Upgrade Membership', icon: 'bi-gem' },
];

export default function GuestLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, logout } = useAuth();
  const { unreadCount } = useNotifications();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    document.body.classList.add('dashboard-body');
    return () => document.body.classList.remove('dashboard-body');
  }, []);

  useEffect(() => setSidebarOpen(false), [location.pathname]);

  const handleLogout = async () => {
    await logout();
    toast.success('Signed out');
    navigate('/login');
  };

  return (
    <>
      <aside className={`ls-sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="ls-brand">
          <Link to="/"><img src="/img/logo_sticky.svg" height="40" alt="LuxuryStay" /></Link>
        </div>
        <nav className="ls-nav">
          <div className="ls-nav-section">MY STAY</div>
          {LINKS.slice(0, 2).map((link) => (
            <NavLink key={link.to} to={link.to} end={link.end} className={({ isActive }) => (isActive ? 'active' : undefined)}>
              <i className={`bi ${link.icon}`} />{link.label}
            </NavLink>
          ))}
          <div className="ls-nav-section">ACCOUNT</div>
          {LINKS.slice(2).map((link) => (
            <NavLink key={link.to} to={link.to} className={({ isActive }) => (isActive ? 'active' : undefined)}>
              <i className={`bi ${link.icon}`} />{link.label}
            </NavLink>
          ))}
        </nav>
        <div className="ls-side-foot">
          <i className="bi bi-star-fill" style={{ color: 'var(--ls-gold-soft)' }} />{' '}
          {(user?.membershipTier || 'Member')?.toString().charAt(0).toUpperCase() + (user?.membershipTier || 'member').slice(1)} Member<br />
          &copy; {new Date().getFullYear()} LuxuryStay
        </div>
      </aside>
      <div className="ls-sidebar-overlay" onClick={() => setSidebarOpen(false)} />

      <header className="ls-topbar">
        <button className="ls-burger" type="button" aria-label="Toggle sidebar" onClick={() => setSidebarOpen((v) => !v)}>
          <i className="bi bi-list" />
        </button>
        <div className="ls-page-title">
          Guest Portal
          <small>Welcome back, {user?.firstName || 'Guest'}</small>
        </div>
        <div style={{ flex: 1 }} />
        <button className="ls-icon-btn" type="button" aria-label="Notifications">
          <i className="bi bi-bell" />
          {unreadCount > 0 ? <span className="dot" /> : null}
        </button>
        <div className="ls-user">
          <Avatar name={fullName(user)} />
          <div>
            <div className="u-name">{fullName(user)}</div>
            <div className="u-role">{(user?.membershipTier || 'Guest') + ' Member'}</div>
          </div>
          <button type="button" className="ls-icon-btn" aria-label="Sign out" onClick={handleLogout} style={{ marginLeft: 6 }}>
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
