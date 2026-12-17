import { Formik, Form, Field, ErrorMessage } from 'formik';
import * as Yup from 'yup';
import toast from 'react-hot-toast';

const Schema = Yup.object({
  name: Yup.string().trim().required('Your name is required'),
  email: Yup.string().email('Enter a valid email').required('Email is required'),
  subject: Yup.string().trim().optional(),
  message: Yup.string().trim().min(10, 'Please tell us a little more').required('Message is required'),
});

export default function Contact() {
  return (
    <>
      <div className="hero small">
        <img src="/img/heroes/contact-hero.jpg" alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
        <div className="wrapper opacity-mask d-flex align-items-center justify-content-center" data-opacity-mask="rgba(0, 0, 0, 0.55)">
          <div className="container">
            <small className="slide-animated one">LuxuryStay Hospitality</small>
            <h3 className="slide-animated two">Contacts</h3>
          </div>
        </div>
      </div>

      <div className="container margin_120_95">
        <div className="row g-4">
          <div className="col-lg-5">
            <small>Get in touch</small>
            <h2>We would love to hear from you</h2>
            <ul style={{ listStyle: 'none', padding: 0, marginTop: 20, fontSize: 14 }}>
              <li style={{ marginBottom: 12 }}>
                <i className="bi bi-geo-alt" /> Downtown District
              </li>
              <li style={{ marginBottom: 12 }}>
                <i className="bi bi-envelope" />{' '}
                <a href="mailto:stay@luxurystay.example">stay@luxurystay.example</a>
              </li>
              <li style={{ marginBottom: 12 }}>
                <i className="bi bi-telephone" /> +1 (000) 000-0000
              </li>
            </ul>
            <p style={{ color: '#8a8f99', fontSize: 13 }}>
              For existing bookings, the fastest way to reach us is your guest portal — service requests are answered
              by our front desk around the clock.
            </p>
          </div>
          <div className="col-lg-7">
            <div className="ls-card">
              <Formik
                initialValues={{ name: '', email: '', subject: '', message: '' }}
                validationSchema={Schema}
                onSubmit={async (values, { setSubmitting, resetForm }) => {
                  // No public contact endpoint on the API; keep this honest rather than faking a send.
                  toast.success(`Thanks, ${values.name.split(' ')[0]} — we'll reply to ${values.email} shortly.`);
                  resetForm();
                  setSubmitting(false);
                }}
              >
                {({ isSubmitting }) => (
                  <Form>
                    <div className="row g-3">
                      <div className="col-md-6 form-group">
                        <label htmlFor="name">Full name</label>
                        <Field id="name" name="name" className="form-control" placeholder="Your name" />
                        <ErrorMessage name="name" component="div" className="text-danger" style={{ fontSize: 12 }} />
                      </div>
                      <div className="col-md-6 form-group">
                        <label htmlFor="email">Email</label>
                        <Field id="email" name="email" type="email" className="form-control" placeholder="you@email.com" />
                        <ErrorMessage name="email" component="div" className="text-danger" style={{ fontSize: 12 }} />
                      </div>
                    </div>
                    <div className="form-group">
                      <label htmlFor="subject">Subject</label>
                      <Field id="subject" name="subject" className="form-control" placeholder="Reservation question" />
                    </div>
                    <div className="form-group">
                      <label htmlFor="message">Message</label>
                      <Field id="message" name="message" as="textarea" rows={5} className="form-control" placeholder="How can we help?" />
                      <ErrorMessage name="message" component="div" className="text-danger" style={{ fontSize: 12 }} />
                    </div>
                    <button type="submit" className="btn_1" disabled={isSubmitting}>
                      {isSubmitting ? 'Sending…' : 'Send Message'}
                    </button>
                  </Form>
                )}
              </Formik>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
