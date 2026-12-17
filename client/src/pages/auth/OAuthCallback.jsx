import { useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import Spinner from '../../components/common/Spinner';
import { useAuth } from '../../hooks/useAuth';
import { homeRouteForUser } from '../../utils/constants';

export default function OAuthCallback() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { setSessionFromToken } = useAuth();
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current) return;
    handled.current = true;

    const error = params.get('error');
    const token = params.get('token');

    (async () => {
      if (error) {
        toast.error(error);
        navigate('/login', { replace: true });
        return;
      }
      if (!token) {
        toast.error('Google sign-in did not return a token');
        navigate('/login', { replace: true });
        return;
      }
      try {
        const user = await setSessionFromToken(token);
        toast.success('Welcome to LuxuryStay!');
        navigate(homeRouteForUser(user), { replace: true });
      } catch {
        navigate('/login', { replace: true });
      }
    })();
  }, [navigate, params, setSessionFromToken]);

  return <Spinner fullPage label="Completing sign-in…" />;
}
