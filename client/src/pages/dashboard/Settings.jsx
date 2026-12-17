import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { settingsApi } from '../../api/settings.api';
import Badge from '../../components/common/Badge';
import Spinner from '../../components/common/Spinner';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';

const INTEGRATIONS = [
  {
    key: 'stripe',
    label: 'Stripe',
    description: 'Card payments & pre-authorizations',
    fields: [{ name: 'apiKey', label: 'Secret API Key', type: 'password', placeholder: 'sk_live_… or sk_test_…' }],
  },
  {
    key: 'bookingCom',
    label: 'Booking.com',
    description: 'OTA channel inventory & reservation sync',
    fields: [
      { name: 'hotelId', label: 'Property / Hotel ID', type: 'text', placeholder: 'e.g. 1234567' },
      { name: 'apiKey', label: 'Connectivity API Key', type: 'password', placeholder: 'Enter API key' },
    ],
  },
  {
    key: 'twilio',
    label: 'Twilio',
    description: 'SMS check-in alerts & guest notifications',
    fields: [
      { name: 'sid', label: 'Account SID', type: 'text', placeholder: 'ACxxxxxxxxxxxxxxxx' },
      { name: 'token', label: 'Auth Token', type: 'password', placeholder: 'Enter auth token' },
    ],
  },
  {
    key: 'mailgun',
    label: 'Mailgun',
    description: 'Transactional email relay fallback',
    fields: [
      { name: 'domain', label: 'Sending Domain', type: 'text', placeholder: 'mg.yourdomain.com' },
      { name: 'apiKey', label: 'API Key', type: 'password', placeholder: 'key-xxxxxxxx' },
    ],
  },
];

export default function Settings() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['settings'],
    queryFn: () => settingsApi.get(),
    staleTime: 30_000,
  });
  const settings = data?.settings;

  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [configTarget, setConfigTarget] = useState(null);
  const [credForm, setCredForm] = useState({});
  const [savingIntegration, setSavingIntegration] = useState(false);

  if (isLoading) return <Spinner label="Loading settings…" />;
  if (!settings) {
    return (
      <div className="ls-card">
        <EmptyState icon="bi-gear" title="Settings unavailable" text="Settings are restricted to administrators." />
      </div>
    );
  }

  const draft = form || settings;
  const setSection = (section, key) => (e) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setForm((f) => {
      const base = f || JSON.parse(JSON.stringify(settings));
      return { ...base, [section]: { ...base[section], [key]: value } };
    });
  };

  const handleSave = async (e) => {
    if (e) e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        property: {
          ...draft.property,
          starRating: Number(draft.property?.starRating) || 5,
        },
        taxes: {
          roomTaxPct: Number(draft.taxes?.roomTaxPct) || 0,
          serviceChargePct: Number(draft.taxes?.serviceChargePct) || 0,
          cityTaxPerNight: Number(draft.taxes?.cityTaxPerNight) || 0,
        },
        policies: {
          cancellationHours: Number(draft.policies?.cancellationHours) || 0,
          lateCheckoutFee: Number(draft.policies?.lateCheckoutFee) || 0,
          noShowFee: Number(draft.policies?.noShowFee) || 0,
          smokingAllowed: Boolean(draft.policies?.smokingAllowed),
          petsAllowed: Boolean(draft.policies?.petsAllowed),
        },
        notifications: draft.notifications,
      };
      await settingsApi.update(payload);
      toast.success('Settings saved successfully');
      setForm(null);
      queryClient.invalidateQueries({ queryKey: ['settings'] });
    } catch {
      // interceptor
    } finally {
      setSaving(false);
    }
  };

  const openConfigure = (integrationDef) => {
    const existing = draft.integrations?.[integrationDef.key] || {};
    const initial = {};
    integrationDef.fields.forEach((f) => {
      const val = existing[f.name] || '';
      initial[f.name] = val === '********' ? '' : val;
    });
    setCredForm(initial);
    setConfigTarget(integrationDef);
  };

  const saveIntegrationModal = async (e) => {
    e.preventDefault();
    if (!configTarget) return;
    setSavingIntegration(true);
    try {
      const payload = { connected: true };
      Object.entries(credForm).forEach(([k, v]) => {
        if (v !== '' && v !== '********') payload[k] = v;
      });
      await settingsApi.updateIntegration(configTarget.key, payload);
      toast.success(`${configTarget.label} connected & saved`);
      setConfigTarget(null);
      setForm(null);
      queryClient.invalidateQueries({ queryKey: ['settings'] });
    } catch {
      // interceptor
    } finally {
      setSavingIntegration(false);
    }
  };

  const disconnectIntegration = async (key, label) => {
    setSavingIntegration(true);
    try {
      await settingsApi.updateIntegration(key, { connected: false });
      toast.success(`${label} disconnected`);
      setConfigTarget(null);
      setForm(null);
      queryClient.invalidateQueries({ queryKey: ['settings'] });
    } catch {
      // interceptor
    } finally {
      setSavingIntegration(false);
    }
  };

  const p = draft.property || {};
  const t = draft.taxes || {};
  const pol = draft.policies || {};
  const n = draft.notifications || {};

  return (
    <>
      <div className="ls-page-head">
        <div>
          <h1>Settings</h1>
          <p>Property, taxes, policies and integrations. Tax changes apply to new bookings; issued invoices keep their snapshot rates.</p>
        </div>
      </div>

      <form onSubmit={handleSave}>
        <div className="row g-4">
          <div className="col-lg-6">
            <div className="ls-card">
              <div className="ls-card-head"><h3>Property</h3></div>
              <div className="form-group">
                <label htmlFor="propName">Hotel name</label>
                <input id="propName" className="form-control" value={p.name || ''} onChange={setSection('property', 'name')} />
              </div>
              <div className="form-group">
                <label htmlFor="address">Address</label>
                <input id="address" className="form-control" value={p.address || ''} onChange={setSection('property', 'address')} />
              </div>
              <div className="row g-3">
                <div className="col-6 form-group">
                  <label htmlFor="phone">Phone</label>
                  <input id="phone" className="form-control" value={p.phone || ''} onChange={setSection('property', 'phone')} />
                </div>
                <div className="col-6 form-group">
                  <label htmlFor="email">Email</label>
                  <input id="email" type="email" className="form-control" value={p.email || ''} onChange={setSection('property', 'email')} />
                </div>
              </div>
              <div className="row g-3">
                <div className="col-3 form-group">
                  <label htmlFor="starRating">Stars</label>
                  <select id="starRating" className="form-control" value={p.starRating ?? 5} onChange={setSection('property', 'starRating')}>
                    {[1, 2, 3, 4, 5].map((s) => (
                      <option key={s} value={s}>{s} Star{s === 1 ? '' : 's'}</option>
                    ))}
                  </select>
                </div>
                <div className="col-3 form-group">
                  <label htmlFor="currency">Currency</label>
                  <input id="currency" className="form-control" value={p.currency || ''} onChange={setSection('property', 'currency')} />
                </div>
                <div className="col-3 form-group">
                  <label htmlFor="checkInTime">Check-in</label>
                  <input id="checkInTime" className="form-control" value={p.checkInTime || ''} onChange={setSection('property', 'checkInTime')} placeholder="14:00" />
                </div>
                <div className="col-3 form-group">
                  <label htmlFor="checkOutTime">Check-out</label>
                  <input id="checkOutTime" className="form-control" value={p.checkOutTime || ''} onChange={setSection('property', 'checkOutTime')} placeholder="12:00" />
                </div>
              </div>
            </div>
          </div>

          <div className="col-lg-6">
            <div className="ls-card">
              <div className="ls-card-head"><h3>Taxes &amp; charges</h3></div>
              <div className="form-group">
                <label htmlFor="roomTaxPct">Room tax (%)</label>
                <input id="roomTaxPct" type="number" min="0" step="0.01" className="form-control" value={t.roomTaxPct ?? ''} onChange={setSection('taxes', 'roomTaxPct')} />
              </div>
              <div className="form-group">
                <label htmlFor="serviceChargePct">Service charge (%)</label>
                <input id="serviceChargePct" type="number" min="0" step="0.01" className="form-control" value={t.serviceChargePct ?? ''} onChange={setSection('taxes', 'serviceChargePct')} />
              </div>
              <div className="form-group">
                <label htmlFor="cityTaxPerNight">City tax per night (USD)</label>
                <input id="cityTaxPerNight" type="number" min="0" step="0.01" className="form-control" value={t.cityTaxPerNight ?? ''} onChange={setSection('taxes', 'cityTaxPerNight')} />
              </div>
            </div>

            <div className="ls-card" style={{ marginTop: 22 }}>
              <div className="ls-card-head"><h3>Policies</h3></div>
              <div className="row g-3">
                <div className="col-4 form-group">
                  <label htmlFor="cancellationHours">Cancellation (hrs)</label>
                  <input id="cancellationHours" type="number" min="0" className="form-control" value={pol.cancellationHours ?? ''} onChange={setSection('policies', 'cancellationHours')} />
                </div>
                <div className="col-4 form-group">
                  <label htmlFor="lateCheckoutFee">Late check-out fee</label>
                  <input id="lateCheckoutFee" type="number" min="0" className="form-control" value={pol.lateCheckoutFee ?? ''} onChange={setSection('policies', 'lateCheckoutFee')} />
                </div>
                <div className="col-4 form-group">
                  <label htmlFor="noShowFee">No-show fee</label>
                  <input id="noShowFee" type="number" min="0" className="form-control" value={pol.noShowFee ?? ''} onChange={setSection('policies', 'noShowFee')} />
                </div>
              </div>
              <label style={{ fontSize: 13, display: 'block', marginBottom: 8 }}>
                <input type="checkbox" checked={Boolean(pol.smokingAllowed)} onChange={setSection('policies', 'smokingAllowed')} style={{ marginRight: 8 }} />
                Smoking allowed
              </label>
              <label style={{ fontSize: 13, display: 'block' }}>
                <input type="checkbox" checked={Boolean(pol.petsAllowed)} onChange={setSection('policies', 'petsAllowed')} style={{ marginRight: 8 }} />
                Pets allowed
              </label>
            </div>
          </div>
        </div>

        <div className="ls-card" style={{ marginTop: 22 }}>
          <div className="ls-card-head"><h3>Notifications</h3></div>
          {[
            ['newBookingAlert', 'New booking alerts'],
            ['maintenanceAlert', 'Maintenance alerts'],
            ['lowRatingAlert', 'Low rating alerts'],
            ['dailyReportEmail', 'Daily report email'],
          ].map(([key, label]) => (
            <label key={key} style={{ fontSize: 13, display: 'block', marginBottom: 8 }}>
              <input
                type="checkbox"
                checked={Boolean(n[key])}
                onChange={setSection('notifications', key)}
                style={{ marginRight: 8 }}
              />
              {label}
            </label>
          ))}
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
            <button type="submit" className="ls-btn gold" disabled={saving}>
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      </form>

      <div className="ls-card" style={{ marginTop: 22 }}>
        <div className="ls-card-head"><h3>Integrations</h3></div>
        {INTEGRATIONS.map((intDef) => {
          const integration = draft.integrations?.[intDef.key] || {};
          const connected = Boolean(integration.connected);
          return (
            <div
              key={intDef.key}
              style={{
                display: 'flex',
                gap: 12,
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                padding: '14px 0',
                borderBottom: '1px solid #f0eee8',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <strong style={{ fontSize: 14 }}>{intDef.label}</strong>
                  <Badge status={connected ? 'confirmed' : 'muted'} label={connected ? 'Connected' : 'Disconnected'} />
                </div>
                <div style={{ fontSize: 12, color: '#8a8f99', marginTop: 2 }}>{intDef.description}</div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="ls-btn outline sm" onClick={() => openConfigure(intDef)}>
                  <i className="bi bi-sliders" /> Configure
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <Modal
        open={Boolean(configTarget)}
        title={configTarget ? `Configure ${configTarget.label}` : ''}
        onClose={() => setConfigTarget(null)}
      >
        {configTarget ? (
          <form onSubmit={saveIntegrationModal}>
            <p style={{ fontSize: 13, color: '#8a8f99' }}>{configTarget.description}</p>
            {configTarget.fields.map((field) => (
              <div className="form-group" key={field.name}>
                <label htmlFor={`cred-${field.name}`}>{field.label}</label>
                <input
                  id={`cred-${field.name}`}
                  type={field.type}
                  className="form-control"
                  value={credForm[field.name] || ''}
                  onChange={(e) => setCredForm((c) => ({ ...c, [field.name]: e.target.value }))}
                  placeholder={field.placeholder}
                  required
                  autoComplete="off"
                />
              </div>
            ))}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 14 }}>
              {draft.integrations?.[configTarget.key]?.connected ? (
                <button
                  type="button"
                  className="ls-btn danger"
                  disabled={savingIntegration}
                  onClick={() => disconnectIntegration(configTarget.key, configTarget.label)}
                >
                  Disconnect
                </button>
              ) : null}
              <button type="button" className="ls-btn outline" onClick={() => setConfigTarget(null)}>Cancel</button>
              <button type="submit" className="ls-btn gold" disabled={savingIntegration}>
                {savingIntegration ? 'Connecting…' : 'Save & Connect'}
              </button>
            </div>
          </form>
        ) : null}
      </Modal>
    </>
  );
}
