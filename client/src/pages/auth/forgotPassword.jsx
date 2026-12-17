import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Formik, Form, Field, ErrorMessage } from 'formik';
import * as Yup from 'yup';
import toast from 'react-hot-toast';
import AuthLayout from '../../components/layout/AuthLayout';
import { authApi } from '../../api/auth.api';

const RequestSchema = Yup.object({
  email: Yup.string().email('Enter a valid email').required('Email is required'),
});

const ResetSchema = Yup.object({
  email: Yup.string().email('Enter a valid email').required('Email is required'),
  token: Yup.string().trim().required('Reset token is required'),
  newPassword: Yup.string()
    .min(8, 'At least 8 characters')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/, 'Must include uppercase, lowercase, a number and a symbol')
    .required('New password is required'),
  confirmPassword: Yup.string().oneOf([Yup.ref('newPassword')], 'Passwords must match').required('Please confirm'),
});

export default function ForgotPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [sent, setSent] = useState(false);
  const hasToken = Boolean(params.get('token'));

  if (hasToken) {
    return (
      <AuthLayout>
        <h2>Reset your password</h2>
        <p className="sub">Choose a new password for your account.</p>
        <Formik
          initialValues={{ email: params.get('email') || '', token: params.get('token') || '', newPassword: '', confirmPassword: '' }}
          validationSchema={ResetSchema}
          onSubmit={async (values, { setSubmitting }) => {
            try {
              await authApi.resetPassword(values.email, values.token, values.newPassword);
              toast.success('Password updated — please sign in');
              navigate('/login', { replace: true });
            } catch {
              // handled
            } finally {
              setSubmitting(false);
            }
          }}
        >
          {({ isSubmitting }) => (
            <Form>
              <div className="form-group">
                <label htmlFor="email">Email Address</label>
                <Field id="email" name="email" type="email" className="form-control" />
                <ErrorMessage name="email" component="div" className="text-danger" style={{ fontSize: 12 }} />
              </div>
              <div className="form-group">
                <label htmlFor="token">Reset token</label>
                <Field id="token" name="token" className="form-control" />
                <ErrorMessage name="token" component="div" className="text-danger" style={{ fontSize: 12 }} />
              </div>
              <div className="form-group">
                <label htmlFor="newPassword">New password</label>
                <Field id="newPassword" name="newPassword" type="password" className="form-control" placeholder="••••••••" autoComplete="new-password" />
                <ErrorMessage name="newPassword" component="div" className="text-danger" style={{ fontSize: 12 }} />
              </div>
              <div className="form-group">
                <label htmlFor="confirmPassword">Confirm new password</label>
                <Field id="confirmPassword" name="confirmPassword" type="password" className="form-control" placeholder="••••••••" autoComplete="new-password" />
                <ErrorMessage name="confirmPassword" component="div" className="text-danger" style={{ fontSize: 12 }} />
              </div>
              <button type="submit" className="ls-btn gold w-100" style={{ padding: 12, fontSize: 14 }} disabled={isSubmitting}>
                {isSubmitting ? 'Updating…' : 'Reset Password'}
              </button>
            </Form>
          )}
        </Formik>
        <p className="ls-auth-foot"><Link to="/login">Back to sign in</Link></p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <h2>Forgot password?</h2>
      <p className="sub">Enter your email and we&apos;ll send you a reset link.</p>
      {sent ? (
        <div className="alert alert-success" style={{ fontSize: 13 }}>
          If an account exists for that email, a password reset link is on its way.
        </div>
      ) : null}
      <Formik
        initialValues={{ email: '' }}
        validationSchema={RequestSchema}
        onSubmit={async (values, { setSubmitting }) => {
          try {
            await authApi.forgotPassword(values.email);
            setSent(true);
            toast.success('Reset email sent');
          } catch {
            // handled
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
              <ErrorMessage name="email" component="div" className="text-danger" style={{ fontSize: 12 }} />
            </div>
            <button type="submit" className="ls-btn gold w-100" style={{ padding: 12, fontSize: 14 }} disabled={isSubmitting}>
              {isSubmitting ? 'Sending…' : 'Send Reset Link'}
            </button>
          </Form>
        )}
      </Formik>
      <p className="ls-auth-foot">
        Remembered it? <Link to="/login">Sign in</Link>
      </p>
    </AuthLayout>
  );
}
