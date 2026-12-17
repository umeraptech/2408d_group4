import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Formik, Form, Field, ErrorMessage } from 'formik';
import * as Yup from 'yup';
import toast from 'react-hot-toast';
import AuthLayout from '../../components/layout/AuthLayout';
import { authApi } from '../../api/auth.api';
import { useAuth } from '../../hooks/useAuth';
import { homeRouteForUser } from '../../utils/constants';

const Schema = Yup.object({
  email: Yup.string().email('Enter a valid email').required('Email is required'),
  code: Yup.string().trim().length(6, 'Code is 6 digits').required('Verification code is required'),
});

export default function VerifyEmail() {
  const location = useLocation();
  const navigate = useNavigate();
  const { setSessionFromToken } = useAuth();
  const [resending, setResending] = useState(false);

  return (
    <AuthLayout>
      <h2>Verify your email</h2>
      <p className="sub">Enter the 6-digit code sent to your Gmail address.</p>

      <Formik
        initialValues={{ email: location.state?.email || '', code: '' }}
        validationSchema={Schema}
        onSubmit={async (values, { setSubmitting }) => {
          try {
            const data = await authApi.verifyEmail(values.email, values.code);
            toast.success('Email verified — welcome to LuxuryStay!');
            if (data?.accessToken) {
              const user = await setSessionFromToken(data.accessToken);
              navigate(homeRouteForUser(user), { replace: true });
            } else {
              navigate('/login', { replace: true });
            }
          } catch {
            // handled by interceptor
          } finally {
            setSubmitting(false);
          }
        }}
      >
        {({ isSubmitting, values }) => (
          <Form>
            <div className="form-group">
              <label htmlFor="email">Email Address</label>
              <Field id="email" name="email" type="email" className="form-control" placeholder="you@gmail.com" autoComplete="email" />
              <ErrorMessage name="email" component="div" className="text-danger" style={{ fontSize: 12 }} />
            </div>
            <div className="form-group">
              <label htmlFor="code">Verification code</label>
              <Field id="code" name="code" className="form-control" placeholder="123456" inputMode="numeric" maxLength={6} />
              <ErrorMessage name="code" component="div" className="text-danger" style={{ fontSize: 12 }} />
            </div>
            <button type="submit" className="ls-btn gold w-100" style={{ padding: 12, fontSize: 14 }} disabled={isSubmitting}>
              {isSubmitting ? 'Verifying…' : 'Verify Email'}
            </button>
            <div style={{ textAlign: 'center', marginTop: 14, fontSize: 13 }}>
              Didn&apos;t receive it?{' '}
              <button
                type="button"
                style={{ background: 'none', border: 'none', color: 'var(--ls-gold)', fontWeight: 600, cursor: 'pointer', padding: 0 }}
                disabled={resending || !values.email}
                onClick={async () => {
                  setResending(true);
                  try {
                    await authApi.resendVerify(values.email);
                    toast.success('A new code was sent');
                  } catch {
                    // handled
                  } finally {
                    setResending(false);
                  }
                }}
              >
                Resend code
              </button>
            </div>
          </Form>
        )}
      </Formik>

      <p className="ls-auth-foot">
        <Link to="/login">Back to sign in</Link>
      </p>
    </AuthLayout>
  );
}
