import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Formik, Form, Field, ErrorMessage } from 'formik';
import * as Yup from 'yup';
import toast from 'react-hot-toast';
import AuthLayout from '../../components/layout/AuthLayout';
import { useAuth } from '../../hooks/useAuth';
import { homeRouteForUser } from '../../utils/constants';

const LoginSchema = Yup.object({
  email: Yup.string().email('Enter a valid email').required('Email is required'),
  password: Yup.string().required('Password is required'),
});

export default function Login() {
  const [roleTab, setRoleTab] = useState('guest');
  const [showPassword, setShowPassword] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <AuthLayout>
      <h2>Welcome back</h2>
      <p className="sub">Sign in to manage your stay or your property</p>

      <div className="role-tabs">
        <button type="button" className={roleTab === 'guest' ? 'active' : ''} onClick={() => setRoleTab('guest')}>
          Guest
        </button>
        <button type="button" className={roleTab === 'staff' ? 'active' : ''} onClick={() => setRoleTab('staff')}>
          Staff
        </button>
      </div>

      <Formik
        initialValues={{ email: '', password: '' }}
        validationSchema={LoginSchema}
        onSubmit={async (values, { setSubmitting }) => {
          try {
            const data = await login(values.email, values.password);
            toast.success('Welcome back!');
            const from = location.state?.from;
            const target = from && from !== '/login' ? from : homeRouteForUser(data.user);
            navigate(target, {
              replace: true,
              state: location.state?.bookingData ? { bookingData: location.state.bookingData } : undefined,
            });
          } catch {
            // toast handled by axios interceptor
          } finally {
            setSubmitting(false);
          }
        }}
      >
        {({ isSubmitting }) => (
          <Form>
            <div className="form-group">
              <label htmlFor="email">Email Address</label>
              <Field id="email" name="email" type="email" className="form-control" placeholder="you@email.com" autoComplete="email" />
              <ErrorMessage name="email" component="div" className="text-danger" style={{ fontSize: 12, marginTop: 4 }} />
            </div>
            <div className="form-group">
              <label htmlFor="password">Password</label>
              <div className="input-group">
                <Field
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  className="form-control"
                  placeholder="••••••••"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  className="input-group-text"
                  style={{ background: '#fff', borderColor: 'var(--ls-line)', cursor: 'pointer' }}
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  <i className={`bi ${showPassword ? 'bi-eye-slash' : 'bi-eye'}`} />
                </button>
              </div>
              <ErrorMessage name="password" component="div" className="text-danger" style={{ fontSize: 12, marginTop: 4 }} />
            </div>
            <div className="d-flex justify-content-between align-items-center" style={{ marginBottom: 18 }}>
              <label style={{ fontSize: 12, color: '#555' }}>
                <input type="checkbox" style={{ marginRight: 6 }} /> Remember me
              </label>
              <Link to="/forgot-password" style={{ fontSize: 12, color: 'var(--ls-gold)', fontWeight: 600 }}>
                Forgot password?
              </Link>
            </div>
            <button type="submit" className="ls-btn gold w-100" style={{ padding: 12, fontSize: 14 }} disabled={isSubmitting}>
              {isSubmitting ? 'Signing in…' : 'Sign In'}
            </button>
          </Form>
        )}
      </Formik>

      <div className="ls-divider" />
      <p style={{ textAlign: 'center', fontSize: 13, color: '#8a8f99', margin: '0 0 14px' }}>Or continue with</p>
      <div style={{ display: 'flex', gap: 10 }}>
        <a href="/api/auth/google" className="ls-btn outline w-100" style={{ textAlign: 'center' }}>
          <i className="bi bi-google" /> Google
        </a>
        <button type="button" className="ls-btn outline w-100" onClick={() => toast('Apple sign-in is not configured on this server')}>
          <i className="bi bi-apple" /> Apple
        </button>
      </div>

      <p className="ls-auth-foot">
        Don&apos;t have an account? <Link to="/register">Create one</Link>
      </p>
    </AuthLayout>
  );
}
