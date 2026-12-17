import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { homeRouteForUser } from '../utils/constants';

export default function Forbidden() {
  const { user } = useAuth();
  const home = user ? homeRouteForUser(user) : '/';

  return (
    <div className="container margin_120_95" style={{ textAlign: 'center', paddingTop: 80, paddingBottom: 80 }}>
      <div style={{ fontSize: 72, color: '#c0392b', marginBottom: 20 }}>
        <i className="bi bi-shield-lock" />
      </div>
      <h2 style={{ color: '#24262d', marginBottom: 12 }}>Access Denied</h2>
      <p style={{ color: '#8a8f99', marginBottom: 24 }}>
        You do not have permission to view this page.
      </p>
      <Link to={home} className="btn_1">
        <i className="bi bi-house-door" /> Back to my page
      </Link>
    </div>
  );
}
