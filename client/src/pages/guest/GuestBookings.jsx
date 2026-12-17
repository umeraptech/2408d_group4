import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { reservationApi } from '../../api/reservation.api';
import { serviceRequestApi } from '../../api/serviceRequest.api';
import { maintenanceApi } from '../../api/maintenance.api';
import { useSocket } from '../../hooks/useSocket';
import { formatDate, formatMoney } from '../../utils/format';
import Badge from '../../components/common/Badge';
import Spinner from '../../components/common/Spinner';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import ConfirmDialog from '../../components/common/ConfirmDialog';

const SERVICE_TYPES = ['room_service', 'wake_up_call', 'transportation', 'spa_booking', 'late_checkout', 'extra_pillows', 'other'];

export default function GuestBookings() {
  const { subscribe } = useSocket();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState('');
  const [cancelTarget, setCancelTarget] = useState(null);
  const [serviceFor, setServiceFor] = useState(null);
  const [issueFor, setIssueFor] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const offCancel = subscribe('reservation:cancelled', () => queryClient.invalidateQueries({ queryKey: ['my-reservations'] }));
    const offConfirm = subscribe('reservation:confirmed', () => queryClient.invalidateQueries({ queryKey: ['my-reservations'] }));
    const offCheckedIn = subscribe('reservation:checkedIn', () => queryClient.invalidateQueries({ queryKey: ['my-reservations'] }));
    return () => {
      offCancel?.();
      offConfirm?.();
      offCheckedIn?.();
    };
  }, [subscribe, queryClient]);

  const { data, isLoading } = useQuery({
    queryKey: ['my-reservations', status],
    queryFn: () => reservationApi.mine({ status: status || undefined, limit: 50 }),
    staleTime: 15_000,
  });
  const reservations = data?.reservations || [];

  return (
    <>
      <div className="ls-page-head">
        <div>
          <h1>Bookings &amp; Stays</h1>
          <p>Your reservations, requests and stay tools.</p>
        </div>
        <div className="actions">
          <Link to="/rooms" className="ls-btn gold">
            <i className="bi bi-plus-lg" /> Book a stay
          </Link>
        </div>
      </div>

      <div className="ls-card">
        <select className="ls-input" style={{ width: 200, marginBottom: 16 }} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
          <option value="">All bookings</option>
          <option value="pending">Pending</option>
          <option value="confirmed">Confirmed</option>
          <option value="checked_in">Checked in</option>
          <option value="checked_out">Checked out</option>
          <option value="cancelled">Cancelled</option>
          <option value="no_show">No show</option>
        </select>

        {isLoading ? (
          <Spinner label="Loading your bookings…" />
        ) : reservations.length === 0 ? (
          <EmptyState icon="bi-calendar-range" title="No bookings yet" text="When you reserve a stay it will appear here." action={<Link to="/rooms" className="ls-btn gold sm">Browse rooms</Link>} />
        ) : (
          reservations.map((r) => (
            <div key={r._id} style={{ padding: '18px 0', borderBottom: '1px solid #f0eee8' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>
                    {r.roomType?.name || 'LuxuryStay'} — Room {r.room?.roomNumber || '—'}
                  </div>
                  <div style={{ fontSize: 13, color: '#8a8f99' }}>
                    {r.bookingId} · {formatDate(r.checkIn)} → {formatDate(r.checkOut)} · {r.nights} night{r.nights === 1 ? '' : 's'} · {formatMoney(r.totalAmount)}
                  </div>
                  {r.specialRequests ? <div style={{ fontSize: 12, color: '#8a8f99' }}>“{r.specialRequests}”</div> : null}
                  {r.status === 'pending' ? (
                    <div style={{ fontSize: 12, color: '#8a6d00', marginTop: 4 }}>
                      Pending — awaiting confirmation from our team.
                    </div>
                  ) : null}
                </div>
                <Badge status={r.status} />
                {r.status === 'checked_in' && r.keyCode ? (
                  <span className="ls-badge gold">Room key: {r.keyCode}</span>
                ) : null}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                {['confirmed', 'checked_in'].includes(r.status) ? (
                  <>
                    <button type="button" className="ls-btn outline sm" onClick={() => setServiceFor(r)}>
                      <i className="bi bi-bell-concierge" /> Request a service
                    </button>
                    <button type="button" className="ls-btn outline sm" onClick={() => setIssueFor(r)}>
                      <i className="bi bi-tools" /> Report an issue
                    </button>
                  </>
                ) : null}
                {['pending', 'confirmed'].includes(r.status) ? (
                  <button type="button" className="ls-btn ghost sm" onClick={() => setCancelTarget(r)}>
                    Cancel booking
                  </button>
                ) : null}
                {r.status === 'checked_out' ? (
                  <Link to="/guest/feedback" className="ls-btn gold sm">
                    Leave feedback
                  </Link>
                ) : null}
              </div>
            </div>
          ))
        )}
      </div>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title={`Cancel ${cancelTarget?.bookingId || 'booking'}?`}
        message="Free cancellation applies up to 48 hours before check-in. This cannot be undone."
        confirmLabel="Cancel booking"
        danger
        busy={busy}
        onCancel={() => setCancelTarget(null)}
        onConfirm={async () => {
          setBusy(true);
          try {
            await reservationApi.cancel(cancelTarget._id, 'Cancelled from guest portal');
            toast.success('Booking cancelled');
            queryClient.invalidateQueries({ queryKey: ['my-reservations'] });
            setCancelTarget(null);
          } catch {
            // interceptor
          } finally {
            setBusy(false);
          }
        }}
      />

      <ServiceRequestModal reservation={serviceFor} onClose={() => setServiceFor(null)} />
      <MaintenanceModal reservation={issueFor} onClose={() => setIssueFor(null)} />
    </>
  );
}

function ServiceRequestModal({ reservation, onClose }) {
  const [form, setForm] = useState({ serviceType: 'room_service', details: '' });
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (reservation) setForm({ serviceType: 'room_service', details: '' });
  }, [reservation]);
  if (!reservation) return null;

  return (
    <Modal open={Boolean(reservation)} title="Request a service" onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          try {
            await serviceRequestApi.create({ reservationId: reservation._id, serviceType: form.serviceType, details: form.details || undefined });
            toast.success('Service request sent to the front desk');
            onClose();
          } catch {
            // interceptor
          } finally {
            setSaving(false);
          }
        }}
      >
        <div className="form-group">
          <label htmlFor="serviceType">Service</label>
          <select id="serviceType" className="form-control" value={form.serviceType} onChange={(e) => setForm((f) => ({ ...f, serviceType: e.target.value }))}>
            {SERVICE_TYPES.map((t) => (
              <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>
            ))}
          </select>
        </div>
        <div className="form-group">
          <label htmlFor="details">Details</label>
          <textarea id="details" className="form-control" rows={3} value={form.details} onChange={(e) => setForm((f) => ({ ...f, details: e.target.value }))} placeholder="Anything we should know?" />
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button type="button" className="ls-btn outline" onClick={onClose}>Cancel</button>
          <button type="submit" className="ls-btn gold" disabled={saving}>{saving ? 'Sending…' : 'Send request'}</button>
        </div>
      </form>
    </Modal>
  );
}

function MaintenanceModal({ reservation, onClose }) {
  const [form, setForm] = useState({ issue: '', category: 'other', priority: 'medium' });
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (reservation) setForm({ issue: '', category: 'other', priority: 'medium' });
  }, [reservation]);
  if (!reservation) return null;

  return (
    <Modal open={Boolean(reservation)} title="Report a maintenance issue" onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          try {
            await maintenanceApi.create({
              room: reservation.room?._id || reservation.room,
              issue: form.issue,
              category: form.category,
              priority: form.priority,
              area: 'room',
            });
            // Mirror the issue as a service request so both boards track it.
            try {
              await serviceRequestApi.create({
                reservationId: reservation._id,
                serviceType: 'other',
                details: `Maintenance issue (${form.category}, ${form.priority}): ${form.issue}`,
              });
            } catch {
              // Maintenance report already filed; service-request mirror is best-effort.
            }
            toast.success('Issue reported — our team is on it');
            onClose();
          } catch {
            // interceptor
          } finally {
            setSaving(false);
          }
        }}
      >
        <div className="form-group">
          <label htmlFor="issue">What needs attention?</label>
          <input id="issue" className="form-control" value={form.issue} onChange={(e) => setForm((f) => ({ ...f, issue: e.target.value }))} placeholder="AC not cooling" required />
        </div>
        <div className="row g-3">
          <div className="col-6 form-group">
            <label htmlFor="category">Category</label>
            <select id="category" className="form-control" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}>
              {['electrical', 'plumbing', 'hvac', 'furniture', 'other'].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="col-6 form-group">
            <label htmlFor="priority">Priority</label>
            <select id="priority" className="form-control" value={form.priority} onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))}>
              {['low', 'medium', 'high', 'urgent'].map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button type="button" className="ls-btn outline" onClick={onClose}>Cancel</button>
          <button type="submit" className="ls-btn gold" disabled={saving}>{saving ? 'Sending…' : 'Report issue'}</button>
        </div>
      </form>
    </Modal>
  );
}
