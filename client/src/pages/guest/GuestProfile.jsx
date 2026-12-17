import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { userApi } from '../../api/user.api';
import { authApi } from '../../api/auth.api';
import { useAuth } from '../../hooks/useAuth';
import Avatar from '../../components/common/Avatar';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import { fullName } from '../../utils/format';

export default function GuestProfile() {
  const { user, refreshUser, logout } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    firstName: user?.firstName || '',
    lastName: user?.lastName || '',
    phone: user?.phone || '',
    country: user?.country || '',
  });
  const [prefs, setPrefs] = useState(user?.preferences || {});
  const [saving, setSaving] = useState(false);
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [savingPw, setSavingPw] = useState(false);
  const fileInputRef = useRef(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (!user) return null;

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const setPref = (k) => (e) => setPrefs((f) => ({ ...f, [k]: e.target.value }));

  const saveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await userApi.update(user._id, { ...form, preferences: prefs });
      await refreshUser();
      toast.success('Profile updated');
    } catch {
      // interceptor
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('image', file);
    try {
      setUploadingAvatar(true);
      await userApi.uploadMyAvatar(formData);
      await refreshUser();
      toast.success('Profile photo updated');
    } catch {
      // interceptor toast
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const response = await userApi.exportMyData();
      const url = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'luxurystay-data-export.pdf';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Your data export PDF has downloaded');
    } catch {
      // interceptor toast
    } finally {
      setExporting(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    try {
      await userApi.deleteMyAccount();
      toast.success('Your account has been deleted');
      await logout();
      navigate('/');
    } catch {
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  const savePassword = async (e) => {
    e.preventDefault();
    setSavingPw(true);
    try {
      await authApi.changePassword(pw.currentPassword, pw.newPassword);
      toast.success('Password changed');
      setPw({ currentPassword: '', newPassword: '' });
    } catch {
      // interceptor
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <>
      <div className="ls-page-head">
        <div>
          <h1>Profile</h1>
          <p>Your account details and stay preferences.</p>
        </div>
      </div>

      <div className="row g-4">
        <div className="col-lg-4">
          <div className="ls-card" style={{ textAlign: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}>
              <Avatar user={user} size={72} />
            </div>
            <input
              type="file"
              ref={fileInputRef}
              accept="image/jpeg,image/png,image/webp"
              onChange={handleAvatarChange}
              style={{ display: 'none' }}
              aria-hidden="true"
              tabIndex={-1}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="ls-btn outline sm w-100"
              disabled={uploadingAvatar}
            >
              <i className="bi bi-camera" /> {uploadingAvatar ? 'Uploading…' : 'Change Photo'}
            </button>
            <h3 style={{ margin: '14px 0 4px' }}>{fullName(user)}</h3>
            <p style={{ fontSize: 13, color: '#8a8f99', marginBottom: 14 }}>{user.email}</p>
            <div style={{ textAlign: 'left', fontSize: 13 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f0eee8' }}>
                <span>Membership</span>
                <strong style={{ textTransform: 'capitalize' }}>{user.membershipTier || 'silver'}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f0eee8' }}>
                <span>Reward points</span>
                <strong>{(user.rewardPoints || 0).toLocaleString()}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0' }}>
                <span>Email verified</span>
                <strong>{user.isEmailVerified ? 'Yes' : 'No'}</strong>
              </div>
            </div>
          </div>
        </div>

        <div className="col-lg-8">
          <div className="ls-card">
            <div className="ls-card-head"><h3>Personal details</h3></div>
            <form onSubmit={saveProfile}>
              <div className="row g-3">
                <div className="col-6 form-group">
                  <label htmlFor="firstName">First name</label>
                  <input id="firstName" className="form-control" value={form.firstName} onChange={set('firstName')} required />
                </div>
                <div className="col-6 form-group">
                  <label htmlFor="lastName">Last name</label>
                  <input id="lastName" className="form-control" value={form.lastName} onChange={set('lastName')} required />
                </div>
              </div>
              <div className="row g-3">
                <div className="col-6 form-group">
                  <label htmlFor="phone">Phone</label>
                  <input id="phone" className="form-control" value={form.phone} onChange={set('phone')} />
                </div>
                <div className="col-6 form-group">
                  <label htmlFor="country">Country</label>
                  <input id="country" className="form-control" value={form.country} onChange={set('country')} />
                </div>
              </div>
              <div className="form-group">
                <label htmlFor="bedPreference">Bed preference</label>
                <input id="bedPreference" className="form-control" value={prefs.bedPreference || ''} onChange={setPref('bedPreference')} placeholder="King, twin, extra pillows…" />
              </div>
              <div className="form-group">
                <label htmlFor="floorPreference">Floor preference</label>
                <input id="floorPreference" className="form-control" value={prefs.floorPreference || ''} onChange={setPref('floorPreference')} placeholder="High floor, quiet corner…" />
              </div>
              <div className="form-group">
                <label htmlFor="dietary">Dietary requirements</label>
                <input id="dietary" className="form-control" value={prefs.dietary || ''} onChange={setPref('dietary')} />
              </div>
              <div className="form-group">
                <label htmlFor="specialRequests">Standing special requests</label>
                <textarea id="specialRequests" className="form-control" rows={2} value={prefs.specialRequests || ''} onChange={setPref('specialRequests')} />
              </div>
              <button type="submit" className="ls-btn gold" disabled={saving}>
                {saving ? 'Saving…' : 'Save profile'}
              </button>
            </form>
          </div>

          <div className="ls-card" style={{ marginTop: 22 }}>
            <div className="ls-card-head"><h3>Change password</h3></div>
            <form onSubmit={savePassword}>
              <div className="form-group">
                <label htmlFor="currentPassword">Current password</label>
                <input id="currentPassword" type="password" className="form-control" value={pw.currentPassword} onChange={(e) => setPw((f) => ({ ...f, currentPassword: e.target.value }))} autoComplete="current-password" />
              </div>
              <div className="form-group">
                <label htmlFor="newPassword">New password</label>
                <input id="newPassword" type="password" className="form-control" value={pw.newPassword} onChange={(e) => setPw((f) => ({ ...f, newPassword: e.target.value }))} autoComplete="new-password" />
                <div style={{ fontSize: 12, color: '#8a8f99', marginTop: 4 }}>Minimum 8 characters with upper, lower, number and symbol.</div>
              </div>
              <button type="submit" className="ls-btn outline" disabled={savingPw}>
                {savingPw ? 'Saving…' : 'Update password'}
              </button>
            </form>
          </div>

          <div className="ls-card" style={{ marginTop: 22 }}>
            <div className="ls-card-head"><h3>Privacy &amp; Data</h3></div>
            <p style={{ fontSize: 13, color: '#8a8f99' }}>
              Your data-processing consent
              {user.consent?.consentGivenAt
                ? ` was given on ${new Date(user.consent.consentGivenAt).toLocaleDateString()} (policy v${user.consent.consentVersion || '1.0'})`
                : ' is on record'}
              ; marketing emails are {user.consent?.marketing ? 'enabled' : 'disabled'}.
              See our <a href="/privacy" target="_blank" rel="noreferrer">Privacy Policy</a>.
            </p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button type="button" className="ls-btn outline" onClick={handleExport} disabled={exporting}>
                <i className="bi bi-download" /> {exporting ? 'Preparing…' : 'Export my data'}
              </button>
              <button type="button" className="ls-btn danger" onClick={() => setConfirmDelete(true)}>
                <i className="bi bi-trash" /> Delete my account
              </button>
            </div>
            <p style={{ fontSize: 12, color: '#8a8f99', marginTop: 10 }}>
              Deleting your account anonymises your personal details and signs you out everywhere.
              Booking and invoice records are kept anonymised for financial compliance.
            </p>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete your account?"
        message="This permanently anonymises your personal data and you will no longer be able to sign in. This cannot be undone."
        confirmLabel="Delete my account"
        danger
        busy={deleting}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={handleDeleteAccount}
      />
    </>
  );
}
