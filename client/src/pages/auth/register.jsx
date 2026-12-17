import { Link, useNavigate } from 'react-router-dom';
import { Formik, Form, Field, ErrorMessage } from 'formik';
import * as Yup from 'yup';
import toast from 'react-hot-toast';
import AuthLayout from '../../components/layout/AuthLayout';
import { authApi } from '../../api/auth.api';

const RegisterSchema = Yup.object({
  firstName: Yup.string().trim().max(50).required('First name is required'),
  lastName: Yup.string().trim().max(50).required('Last name is required'),
  email: Yup.string().email('Enter a valid email').required('Email is required'),
  phone: Yup.string().trim().max(30).optional(),
  country: Yup.string().trim().max(80).optional(),
  password: Yup.string()
    .min(8, 'At least 8 characters')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/, 'Must include uppercase, lowercase, a number and a symbol')
    .required('Password is required'),
  confirmPassword: Yup.string().oneOf([Yup.ref('password')], 'Passwords must match').required('Please confirm your password'),
  dataProcessingConsent: Yup.boolean().oneOf([true], 'You must agree to the Privacy Policy and data processing'),
  marketingConsent: Yup.boolean(),
});

export default function Register() {
  const navigate = useNavigate();

  return (
    <AuthLayout>
      <h2>Create your account</h2>
      <p className="sub">Join LuxuryStay for faster bookings and member rewards</p>

      <Formik
        initialValues={{ firstName: '', lastName: '', email: '', phone: '', country: '', password: '', confirmPassword: '', dataProcessingConsent: false, marketingConsent: false }}
        validationSchema={RegisterSchema}
        onSubmit={async (values, { setSubmitting }) => {
          try {
            const { confirmPassword, ...payload } = values;
            await authApi.register(payload);
            toast.success('Verification code sent to your email');
            navigate('/verify-email', { state: { email: values.email } });
          } catch {
            // handled by interceptor
          } finally {
            setSubmitting(false);
          }
        }}
      >
        {({ isSubmitting }) => (
          <Form>
            <div className="row g-3">
              <div className="col-6 form-group">
                <label htmlFor="firstName">First name</label>
                <Field id="firstName" name="firstName" className="form-control" placeholder="Sarah" autoComplete="given-name" />
                <ErrorMessage name="firstName" component="div" className="text-danger" style={{ fontSize: 12 }} />
              </div>
              <div className="col-6 form-group">
                <label htmlFor="lastName">Last name</label>
                <Field id="lastName" name="lastName" className="form-control" placeholder="Bennett" autoComplete="family-name" />
                <ErrorMessage name="lastName" component="div" className="text-danger" style={{ fontSize: 12 }} />
              </div>
            </div>
            <div className="form-group">
              <label htmlFor="email">Email Address</label>
              <Field id="email" name="email" type="email" className="form-control" placeholder="you@gmail.com" autoComplete="email" />
              <ErrorMessage name="email" component="div" className="text-danger" style={{ fontSize: 12 }} />
            </div>
            <div className="row g-3">
              <div className="col-6 form-group">
                <label htmlFor="phone">Phone</label>
                <Field id="phone" name="phone" className="form-control" placeholder="+1 555 000 1234" autoComplete="tel" />
                <ErrorMessage name="phone" component="div" className="text-danger" style={{ fontSize: 12 }} />
              </div>
              <div className="col-6 form-group">
                <label htmlFor="country">Country</label>
                <Field id="country" name="country" className="form-control" placeholder="United States" autoComplete="country-name" />
                <ErrorMessage name="country" component="div" className="text-danger" style={{ fontSize: 12 }} />
              </div>
            </div>
            <div className="form-group">
              <label htmlFor="password">Password</label>
              <Field id="password" name="password" type="password" className="form-control" placeholder="••••••••" autoComplete="new-password" />
              <ErrorMessage name="password" component="div" className="text-danger" style={{ fontSize: 12 }} />
            </div>
            <div className="form-group">
              <label htmlFor="confirmPassword">Confirm password</label>
              <Field id="confirmPassword" name="confirmPassword" type="password" className="form-control" placeholder="••••••••" autoComplete="new-password" />
              <ErrorMessage name="confirmPassword" component="div" className="text-danger" style={{ fontSize: 12 }} />
            </div>
            <div className="form-group" style={{ fontSize: 13 }}>
              <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontWeight: 'normal' }}>
                <Field type="checkbox" name="dataProcessingConsent" style={{ marginTop: 3 }} />
                <span>
                  I agree to the <Link to="/privacy" target="_blank" rel="noreferrer">Privacy Policy</Link> and
                  the processing of my data to provide the LuxuryStay service. (Required)
                </span>
              </label>
              <ErrorMessage name="dataProcessingConsent" component="div" className="text-danger" style={{ fontSize: 12 }} />
            </div>
            <div className="form-group" style={{ fontSize: 13 }}>
              <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontWeight: 'normal' }}>
                <Field type="checkbox" name="marketingConsent" style={{ marginTop: 3 }} />
                <span>I want to receive offers and marketing emails from LuxuryStay. (Optional — unsubscribe anytime)</span>
              </label>
            </div>
            <button type="submit" className="ls-btn gold w-100" style={{ padding: 12, fontSize: 14 }} disabled={isSubmitting}>
              {isSubmitting ? 'Creating account…' : 'Create Account'}
            </button>
          </Form>
        )}
      </Formik>

      <div className="ls-divider" />
      <a href="/api/auth/google" className="ls-btn outline w-100" style={{ textAlign: 'center' }}>
        <i className="bi bi-google" /> Sign up with Google
      </a>

      <p className="ls-auth-foot">
        Already have an account? <Link to="/login">Sign in</Link>
      </p>
    </AuthLayout>
  );
}
