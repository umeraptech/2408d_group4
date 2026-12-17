import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../../hooks/useAuth';
import { homeRouteForUser } from '../../utils/constants';

const NAV_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/rooms', label: 'Rooms & Suites' },
  { to: '/about', label: 'About' },
  { to: '/restaurant', label: 'Restaurant & Spa' },
  { to: '/news', label: 'News & Events' },
  { to: '/contact', label: 'Contact' },
];

export default function PublicLayout() {
  const [panelOpen, setPanelOpen] = useState(false);
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    document.body.style.overflow = panelOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [panelOpen]);

  const close = () => setPanelOpen(false);

  const handleLogout = async () => {
    await logout();
    close();
    toast.success('Signed out');
    navigate('/');
  };

  return (
    <>
      <div className="layer" onClick={close} style={panelOpen ? { opacity: 1 } : undefined} />
      <header className="reveal_header">
        <div className="container">
          <div className="row align-items-center">
            <div className="col-6">
              <Link to="/" className="logo_normal">
                <img src="/img/logo.svg" height="45" alt="LuxuryStay" />
              </Link>
              <Link to="/" className="logo_sticky">
                <img src="/img/logo_sticky.svg" height="45" alt="LuxuryStay" />
              </Link>
            </div>
            <div className="col-6">
              <nav>
                <ul>
                  {isAuthenticated ? (
                    <>
                      <li>
                        <Link to={homeRouteForUser(user)} className="btn_1 outline sm_btn">
                          {user?.role === 'guest' ? 'Guest Portal' : 'Dashboard'}
                        </Link>
                      </li>
                      <li>
                        <button type="button" className="btn_1 sm_btn" onClick={handleLogout}>
                          Sign Out
                        </button>
                      </li>
                    </>
                  ) : (
                    <li>
                      <Link to="/login" className="btn_1 outline sm_btn">
                        Sign In
                      </Link>
                    </li>
                  )}
                  <li>
                    <Link to="/rooms" className="btn_1">
                      Book Now
                    </Link>
                  </li>
                  <li>
                    <button
                      type="button"
                      className="hamburger_2 open_close_nav_panel"
                      aria-label="Open menu"
                      onClick={() => setPanelOpen(true)}
                    >
                      <div className="hamburger__box">
                        <div className="hamburger__inner" />
                      </div>
                    </button>
                  </li>
                </ul>
              </nav>
            </div>
          </div>
        </div>
      </header>

      <div className={`nav_panel ${panelOpen ? 'show' : ''}`}>
        <button
          type="button"
          className="closebt open_close_nav_panel"
          aria-label="Close menu"
          onClick={close}
        >
          <i className="bi bi-x" />
        </button>
        <div className="logo_panel">
          <img src="/img/logo.svg" height="45" alt="LuxuryStay" />
        </div>
        <div className="sidebar-navigation">
          <nav>
            <ul className="level-1">
              {NAV_LINKS.map((link) => (
                <li key={link.to}>
                  <NavLink to={link.to} end={link.to === '/'} onClick={close} className={({ isActive }) => (isActive ? 'active' : undefined)}>
                    {link.label}
                  </NavLink>
                </li>
              ))}
              {user?.role === 'guest' ? (
                <li>
                  <NavLink to="/guest" onClick={close} className={({ isActive }) => (isActive ? 'active' : undefined)}>
                    Guest Portal
                  </NavLink>
                </li>
              ) : null}
              {user && (user.role === 'admin' || user.role === 'staff') ? (
                <li>
                  <NavLink to="/dashboard" onClick={close} className={({ isActive }) => (isActive ? 'active' : undefined)}>
                    Staff Dashboard
                  </NavLink>
                </li>
              ) : null}
            </ul>
            <div className="panel_footer">
              <div className="phone_element">
                <a href="tel:+10000000000">
                  <i className="bi bi-telephone" />
                  <span>
                    <em>Info and bookings</em>+1 (000) 000-0000
                  </span>
                </a>
              </div>
            </div>
          </nav>
        </div>
      </div>

      <main id="main-content" tabIndex={-1}>
        <Outlet />
      </main>

      <footer className="revealed">
        <div className="footer_bg">
          <div className="gradient_over" />
          <div className="background-image" style={{ backgroundImage: 'url(/img/rooms/3.jpg)' }} />
        </div>
        <div className="container">
          <div className="row move_content">
            <div className="col-lg-4 col-md-12">
              <h5>Contacts</h5>
              <ul>
                <li>Downtown District<br /><br /></li>
                <li><strong><a href="mailto:stay@luxurystay.example">stay@luxurystay.example</a></strong></li>
                <li><strong><a href="tel:+10000000000">+1 (000) 000-0000</a></strong></li>
              </ul>
              <div className="social">
                <ul>
                  <li><a href="#0" aria-label="Instagram"><i className="bi bi-instagram" /></a></li>
                  <li><a href="#0" aria-label="WhatsApp"><i className="bi bi-whatsapp" /></a></li>
                  <li><a href="#0" aria-label="Facebook"><i className="bi bi-facebook" /></a></li>
                  <li><a href="#0" aria-label="Twitter"><i className="bi bi-twitter-x" /></a></li>
                </ul>
              </div>
            </div>
            <div className="col-lg-3 col-md-6 ms-lg-auto">
              <h5>Explore</h5>
              <div className="footer_links">
                <ul>
                  <li><Link to="/">Home</Link></li>
                  <li><Link to="/about">About Us</Link></li>
                  <li><Link to="/rooms">Rooms &amp; Suites</Link></li>
                  <li><Link to="/news">News &amp; Events</Link></li>
                  <li><Link to="/contact">Contacts</Link></li>
                  <li><Link to="/login">Staff Login</Link></li>
                </ul>
              </div>
            </div>
            <div className="col-lg-3 col-md-6">
              <div id="newsletter">
                <h5>Newsletter</h5>
                <form
                  name="newsletter_form"
                  id="newsletter_form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    toast.success('Subscribed — welcome to the club.');
                    e.currentTarget.reset();
                  }}
                >
                  <div className="form-group">
                    <input type="email" name="email_newsletter" id="email_newsletter" className="form-control" placeholder="Your email" required />
                    <button type="submit" id="submit-newsletter" aria-label="Subscribe"><i className="bi bi-send" /></button>
                  </div>
                </form>
                <p>Receive latest offers and promos without spam. You can cancel anytime.</p>
              </div>
            </div>
          </div>
        </div>
        <div className="copy">
          <div className="container">&copy; {new Date().getFullYear()} LuxuryStay Hospitality - All Rights Reserved</div>
        </div>
      </footer>
    </>
  );
}
