import { Link, Outlet } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

export default function EmailVerifiedRoute() {
  const { user } = useAuth();
  if (user?.isEmailVerified === false) {
    return (
      <div className="ls-auth-wrap">
        <div className="ls-auth-bg" />
        <div className="ls-auth-card" style={{ textAlign: 'center' }}>
          <h2>Please verify your email</h2>
          <p className="sub">
            We sent a 6-digit verification code to <strong>{user.email}</strong>. Enter it to activate your account.
          </p>
          <Link to="/verify-email" className="ls-btn gold w-100" style={{ display: 'inline-block', padding: '12px' }}>
            Enter verification code
          </Link>
        </div>
      </div>
    );
  }
  return <Outlet />;
}
