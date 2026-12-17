import { useEffect } from 'react';
import { Link } from 'react-router-dom';

export default function AuthLayout({ children }) {
  useEffect(() => {
    document.body.classList.add('ls-auth-body');
    return () => document.body.classList.remove('ls-auth-body');
  }, []);

  return (
    <div className="ls-auth-wrap">
      <div className="ls-auth-bg" />
      <div className="ls-auth-card">
        <div className="ls-auth-brand">
          <Link to="/"><img src="/img/logo_sticky.svg" height="50" alt="LuxuryStay" /></Link>
        </div>
        {children}
      </div>
    </div>
  );
}
