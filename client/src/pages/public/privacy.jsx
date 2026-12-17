export default function PrivacyPolicy() {
  return (
    <div className="container margin_120_95">
      <div className="title mb-4">
        <small>LuxuryStay Hospitality</small>
        <h2>Privacy Policy</h2>
        <p style={{ color: '#8a8f99' }}>Last updated: December 2026 · Version 1.0</p>
      </div>

      <div style={{ maxWidth: 820 }}>
        <h3>1. What we collect</h3>
        <p>
          When you create an account and book with LuxuryStay we store your name, email address, phone number,
          country, stay preferences, reservations, invoices and any feedback or service requests you submit.
          Passwords are stored only as bcrypt hashes; email-verification codes and password-reset tokens are
          stored hashed and expire quickly.
        </p>

        <h3>2. Why we process your data (lawful basis)</h3>
        <p>
          <strong>Contract:</strong> to create your account, process bookings, issue digital room keys and provide
          invoices. <strong>Consent:</strong> optional marketing emails are sent only if you tick the marketing
          consent box at registration (version 1.0 of this policy). You may withdraw marketing consent at any time
          from your profile.
        </p>

        <h3>3. Your rights</h3>
        <p>
          Under GDPR (and similar laws) you have the right to access, portability, rectification and erasure of
          your personal data. In the guest portal under <strong>Profile → Privacy &amp; Data</strong> you can:
        </p>
        <ul>
          <li><strong>Export my data</strong> — downloads a JSON file with your profile, reservations, invoices, feedback and service requests.</li>
          <li><strong>Delete my account</strong> — anonymises your personal details and deactivates the account. Reservation and invoice records are retained in anonymised form where required for financial/tax compliance.</li>
        </ul>
        <p>
          You can also contact us at <a href="mailto:privacy@luxurystay.example">privacy@luxurystay.example</a> to
          exercise any right or ask questions about this policy.
        </p>

        <h3>4. Sharing &amp; security</h3>
        <p>
          We do not sell your personal data. Photos you upload (avatars, room photos) are hosted on Cloudinary;
          transactional email is sent via Gmail SMTP. Access is protected by short-lived JWTs, httpOnly cookies,
          rate limiting and an audit log of account changes. Backups are encrypted at rest by our database
          provider (MongoDB Atlas) and rotated nightly.
        </p>

        <h3>5. Retention</h3>
        <p>
          Account data is kept while your account is active. After deletion, personal identifiers are removed;
          anonymised booking and invoice records are retained for the statutory accounting period.
        </p>
      </div>
    </div>
  );
}
