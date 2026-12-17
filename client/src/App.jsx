import { Suspense, lazy } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import PublicLayout from './components/layout/PublicLayout';
import DashboardLayout from './components/layout/DashboardLayout';
import GuestLayout from './components/layout/GuestLayout';
import ProtectedRoute from './guards/ProtectedRoute';
import RoleRoute from './guards/RoleRoute';
import EmailVerifiedRoute from './guards/EmailVerifiedRoute';
import Spinner from './components/common/Spinner';
import { useAuth } from './hooks/useAuth';
import { canAccessRoute } from './utils/routePermissions';

// Route-level code splitting: page chunks load on demand so the entry
// bundle stays small and first paint is fast.
const Home = lazy(() => import('./pages/public/index'));
const Rooms = lazy(() => import('./pages/public/rooms'));
const RoomDetail = lazy(() => import('./pages/public/roomDetail'));
const About = lazy(() => import('./pages/public/about'));
const Restaurant = lazy(() => import('./pages/public/restaurant'));
const News = lazy(() => import('./pages/public/news'));
const Contact = lazy(() => import('./pages/public/contact'));
const PrivacyPolicy = lazy(() => import('./pages/public/privacy'));
const BookingConfirmation = lazy(() => import('./pages/public/bookingConfirmation'));
const Forbidden = lazy(() => import('./pages/Forbidden'));

const Login = lazy(() => import('./pages/auth/login'));
const Register = lazy(() => import('./pages/auth/register'));
const ForgotPassword = lazy(() => import('./pages/auth/forgotPassword'));
const VerifyEmail = lazy(() => import('./pages/auth/verifyEmail'));
const OAuthCallback = lazy(() => import('./pages/auth/OAuthCallback'));

const DashboardHome = lazy(() => import('./pages/dashboard/DashboardHome'));
const Reservations = lazy(() => import('./pages/dashboard/Reservations'));
const RoomsAdmin = lazy(() => import('./pages/dashboard/RoomsAdmin'));
const Guests = lazy(() => import('./pages/dashboard/Guests'));
const StaffPage = lazy(() => import('./pages/dashboard/Staff'));
const Billing = lazy(() => import('./pages/dashboard/Billing'));
const Housekeeping = lazy(() => import('./pages/dashboard/Housekeeping'));
const Maintenance = lazy(() => import('./pages/dashboard/Maintenance'));
const ServiceRequests = lazy(() => import('./pages/dashboard/ServiceRequests'));
const Reports = lazy(() => import('./pages/dashboard/Reports'));
const FeedbackAdmin = lazy(() => import('./pages/dashboard/FeedbackAdmin'));
const NewsAdmin = lazy(() => import('./pages/dashboard/News'));
const SettingsPage = lazy(() => import('./pages/dashboard/Settings'));

const GuestDashboard = lazy(() => import('./pages/guest/GuestDashboard'));
const GuestBookings = lazy(() => import('./pages/guest/GuestBookings'));
const GuestProfile = lazy(() => import('./pages/guest/GuestProfile'));
const GuestFeedback = lazy(() => import('./pages/guest/GuestFeedback'));
const UpgradeMembership = lazy(() => import('./pages/guest/UpgradeMembership'));

function DashboardGuard({ children }) {
  const { user } = useAuth();
  const location = useLocation();
  if (user && !canAccessRoute(location.pathname, user)) {
    return <Navigate to="/403" replace />;
  }
  return children || <Outlet />;
}

export default function App() {
  return (
    <>
      <a href="#main-content" className="skip-link">Skip to main content</a>
      <Suspense fallback={<Spinner fullPage />}>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route path="/" element={<Home />} />
            <Route path="/rooms" element={<Rooms />} />
            <Route path="/rooms/:id" element={<RoomDetail />} />
            <Route path="/about" element={<About />} />
            <Route path="/restaurant" element={<Restaurant />} />
            <Route path="/news" element={<News />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/privacy" element={<PrivacyPolicy />} />
          </Route>

          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/verify-email" element={<VerifyEmail />} />
          <Route path="/auth/callback" element={<OAuthCallback />} />
          <Route path="/booking-confirmation/:id" element={<BookingConfirmation />} />
          <Route path="/403" element={<Forbidden />} />

          <Route element={<ProtectedRoute />}>
            <Route element={<RoleRoute roles={['guest']} />}>
              <Route element={<EmailVerifiedRoute />}>
                <Route element={<GuestLayout />}>
                  <Route path="/guest" element={<GuestDashboard />} />
                  <Route path="/guest/bookings" element={<GuestBookings />} />
                  <Route path="/guest/profile" element={<GuestProfile />} />
                  <Route path="/guest/feedback" element={<GuestFeedback />} />
                  <Route path="/guest/upgrade" element={<UpgradeMembership />} />
                </Route>
              </Route>
            </Route>

            <Route element={<RoleRoute roles={['admin', 'staff']} />}>
              <Route element={<DashboardGuard><DashboardLayout /></DashboardGuard>}>
                <Route element={<RoleRoute roles={['admin']} staffRoles={['manager']} />}>
                  <Route path="/dashboard" element={<DashboardHome />} />
                  <Route path="/dashboard/feedback" element={<FeedbackAdmin />} />
                  <Route path="/dashboard/news" element={<NewsAdmin />} />
                </Route>
                <Route element={<RoleRoute roles={['admin']} staffRoles={['manager', 'receptionist']} />}>
                  <Route path="/dashboard/reservations" element={<Reservations />} />
                  <Route path="/dashboard/rooms" element={<RoomsAdmin />} />
                  <Route path="/dashboard/guests" element={<Guests />} />
                  <Route path="/dashboard/billing" element={<Billing />} />
                </Route>
                <Route element={<RoleRoute roles={['admin']} />}>
                  <Route path="/dashboard/staff" element={<StaffPage />} />
                  <Route path="/dashboard/reports" element={<Reports />} />
                  <Route path="/dashboard/settings" element={<SettingsPage />} />
                </Route>
                <Route element={<RoleRoute roles={['admin']} staffRoles={['manager', 'housekeeping']} />}>
                  <Route path="/dashboard/housekeeping" element={<Housekeeping />} />
                </Route>
                <Route element={<RoleRoute roles={['admin']} staffRoles={['manager', 'maintenance']} />}>
                  <Route path="/dashboard/maintenance" element={<Maintenance />} />
                </Route>
                <Route element={<RoleRoute roles={['admin', 'staff']} />}>
                  <Route path="/dashboard/service-requests" element={<ServiceRequests />} />
                </Route>
              </Route>
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </>
  );
}
