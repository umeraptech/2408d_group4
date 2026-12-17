import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { reservationApi } from '../../api/reservation.api';
import { roomApi } from '../../api/room.api';
import { userApi } from '../../api/user.api';
import { settingsApi } from '../../api/settings.api';
import { useSocket } from '../../hooks/useSocket';
import { useAuth } from '../../hooks/useAuth';
import { BOOKING_SOURCES, RESERVATION_STATUSES } from '../../utils/constants';
import { formatDate, formatMoney, fullName } from '../../utils/format';
import Badge from '../../components/common/Badge';
import Avatar from '../../components/common/Avatar';
import Spinner from '../../components/common/Spinner';
import EmptyState from '../../components/common/EmptyState';
import Pagination from '../../components/common/Pagination';
import Modal from '../../components/common/Modal';

const ACTION_LABELS = { created: 'New reservation', confirmed: 'Reservation confirmed', checked_in: 'Guest checked in', checked_out: 'Guest checked out', cancelled: 'Reservation cancelled', updated: 'Reservation updated', no_show: 'Marked as no-show' };

function timeAgo(value) {
  if (!value) return '—';
  const diffMs = Date.now() - new Date(value).getTime();
  if (Number.isNaN(diffMs) || diffMs < 0) return 'Just now';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hour${hrs === 1 ? '' : 's'} ago`;
  const days = Math.floor(hrs / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

export default function Reservations() {
  const { user } = useAuth();
  const { subscribe } = useSocket();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState('');
  const [source, setSource] = useState('');
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [busyId, setBusyId] = useState(null);

  const { data: settingsData } = useQuery({
    queryKey: ['settings'],
    queryFn: () => settingsApi.get(),
    enabled: user?.role === 'admin',
    staleTime: 60_000,
  });
  const cancellationHours = settingsData?.settings?.policies?.cancellationHours ?? 48;
  const cancellationFee = settingsData?.settings?.policies?.noShowFee ?? 100;

  useEffect(() => {
    const handler = (payload) => {
      toast(`${ACTION_LABELS[payload?.action] || 'Reservation update'}${payload?.bookingId ? ` — ${payload.bookingId}` : ''}`, { icon: '📅' });
      queryClient.invalidateQueries({ queryKey: ['reservations'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    };
    const offs = ['reservation:created', 'reservation:confirmed', 'reservation:checkedIn', 'reservation:checkedOut', 'reservation:cancelled', 'reservation:updated'].map((e) => subscribe(e, handler));
    return () => offs.forEach((off) => off?.());
  }, [subscribe, queryClient]);

  const { data, isLoading } = useQuery({
    queryKey: ['reservations', { status, source, page }],
    queryFn: () => reservationApi.list({ status: status || undefined, source: source || undefined, page, limit: 20 }),
    staleTime: 15_000,
  });
  const reservations = data?.reservations || [];
  const pagination = data?.pagination;

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['reservations'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const runAction = async (fn, successMsg, id) => {
    setBusyId(id);
    try {
      await fn();
      toast.success(successMsg);
      invalidate();
    } catch {
      // interceptor
    } finally {
      setBusyId(null);
    }
  };

  const canAct = (r) => ['manager', 'receptionist'].includes(user?.staffRole) || user?.role === 'admin';
  const canConfirmOrNoShow = user?.role === 'admin' || user?.staffRole === 'manager';

  const hoursUntilCheckIn = (r) => (new Date(r.checkIn).getTime() - Date.now()) / (1000 * 60 * 60);

  const handleCancelClick = (r) => {
    const hrs = hoursUntilCheckIn(r);
    if (hrs >= cancellationHours) {
      // On-time cancellation: cancel directly without fee
      runAction(() => reservationApi.cancel(r._id, 'Cancelled from dashboard', false), 'Reservation cancelled', r._id);
    } else {
      setCancelReason('');
      setCancelTarget(r);
    }
  };

  return (
    <>
      <div className="ls-page-head">
        <div>
          <h1>Reservations</h1>
          <p>Bookings, check-ins and check-outs.</p>
        </div>
        <div className="actions">
          <button type="button" className="ls-btn gold" onClick={() => setCreateOpen(true)}>
            <i className="bi bi-plus-lg" /> New Reservation
          </button>
        </div>
      </div>

      <div className="ls-card">
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
          <select className="ls-input" style={{ width: 200 }} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Filter by status">
            <option value="">All statuses</option>
            {RESERVATION_STATUSES.map((s) => (
              <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
            ))}
          </select>
          <select className="ls-input" style={{ width: 200 }} value={source} onChange={(e) => { setSource(e.target.value); setPage(1); }} aria-label="Filter by source">
            <option value="">All sources</option>
            {BOOKING_SOURCES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>

        {isLoading ? (
          <Spinner label="Loading reservations…" />
        ) : reservations.length === 0 ? (
          <EmptyState icon="bi-calendar-x" title="No reservations found" text="Try a different filter." />
        ) : (
          <>
            <div style={{ overflowX: 'auto' }}>
              <table className="ls-table">
                <thead>
                  <tr>
                    <th>Booking</th>
                    <th>Guest</th>
                    <th>Room</th>
                    <th>Stay</th>
                    <th>Booked</th>
                    <th>Cancel Window</th>
                    <th>Total</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {reservations.map((r) => {
                    const hrsLeft = hoursUntilCheckIn(r);
                    const canCancel = ['pending', 'confirmed'].includes(r.status);
                    const isFreeCancel = hrsLeft >= cancellationHours;
                    return (
                    <tr key={r._id}>
                      <td>
                        <div className="g-name">{r.bookingId}</div>
                        <div className="g-mail">{r.source}</div>
                      </td>
                      <td>
                        <div className="guest-cell">
                          <Avatar user={r.guest} />
                          <div>
                            <div className="g-name">{fullName(r.guest)}</div>
                            <div className="g-mail">{r.guest?.email || ''}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        {r.room?.roomNumber || '—'}
                        <div className="g-mail">{r.roomType?.name || ''}</div>
                      </td>
                      <td>
                        {formatDate(r.checkIn)} → {formatDate(r.checkOut)}
                        <div className="g-mail">{r.nights} night{r.nights === 1 ? '' : 's'}</div>
                      </td>
                      <td>
                        <span style={{ fontSize: 12, color: '#555' }}>{timeAgo(r.createdAt)}</span>
                      </td>
                      <td>
                        {canCancel ? (
                          isFreeCancel ? (
                            <span style={{ fontSize: 12, color: '#1f7a52', fontWeight: 600 }}>
                              Free cancel ({Math.floor(hrsLeft)}h left)
                            </span>
                          ) : (
                            <span style={{ fontSize: 12, color: '#c0392b', fontWeight: 600 }}>
                              Late cancel (fee applies)
                            </span>
                          )
                        ) : (
                          <span style={{ color: '#8a8f99' }}>—</span>
                        )}
                      </td>
                      <td>{formatMoney(r.totalAmount)}</td>
                      <td>
                        <Badge status={r.status} />
                        {r.status === 'checked_in' && r.keyCode ? (
                          <span className="ls-badge gold" style={{ marginLeft: 6 }}>Key: {r.keyCode}</span>
                        ) : null}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {canConfirmOrNoShow && r.status === 'pending' ? (
                            <button
                              type="button"
                              className="ls-btn sm"
                              style={{ background: '#2a9d6b', color: '#fff' }}
                              disabled={busyId === r._id}
                              onClick={() => runAction(() => reservationApi.confirm(r._id), 'Reservation confirmed', r._id)}
                            >
                              Confirm
                            </button>
                          ) : null}
                          {canAct(r) && r.status === 'confirmed' ? (
                            <button
                              type="button"
                              className="ls-btn sm"
                              style={{ background: '#0d6efd', color: '#fff' }}
                              disabled={busyId === r._id}
                              onClick={() => runAction(() => reservationApi.checkIn(r._id), 'Checked in', r._id)}
                            >
                              Check-in
                            </button>
                          ) : null}
                          {canAct(r) && r.status === 'checked_in' ? (
                            <button
                              type="button"
                              className="ls-btn sm"
                              style={{ background: '#0d6efd', color: '#fff' }}
                              disabled={busyId === r._id}
                              onClick={() => runAction(() => reservationApi.checkOut(r._id), 'Checked out — cleaning task created', r._id)}
                            >
                              Check-out
                            </button>
                          ) : null}
                          {canConfirmOrNoShow && ['confirmed', 'checked_in'].includes(r.status) ? (
                            <button
                              type="button"
                              className="ls-btn sm"
                              style={{ background: '#6c757d', color: '#fff' }}
                              disabled={busyId === r._id}
                              onClick={() => runAction(() => reservationApi.noShow(r._id), 'Marked as no-show — fee applied', r._id)}
                            >
                              No Show
                            </button>
                          ) : null}
                          {canAct(r) && canCancel ? (
                            <button
                              type="button"
                              className="ls-btn sm"
                              style={{ background: '#c0392b', color: '#fff' }}
                              disabled={busyId === r._id}
                              onClick={() => handleCancelClick(r)}
                            >
                              Cancel
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination pagination={pagination} onPageChange={setPage} />
          </>
        )}
      </div>

      <CreateReservationModal open={createOpen} onClose={() => setCreateOpen(false)} onCreated={invalidate} />

      <Modal
        open={Boolean(cancelTarget)}
        title={`Late Cancellation — ${cancelTarget?.bookingId || ''}`}
        onClose={() => setCancelTarget(null)}
      >
        {cancelTarget ? (
          <div>
            <p style={{ fontSize: 14, color: '#333' }}>
              This is a late cancellation ({Math.max(0, Math.round(hoursUntilCheckIn(cancelTarget)))} hours before check-in; free cancellation window is {cancellationHours}h).
              <br />
              Cancellation fee: <strong>{formatMoney(cancellationFee)}</strong>
            </p>
            <div className="form-group">
              <label htmlFor="cancelReason">Reason</label>
              <input
                id="cancelReason"
                className="form-control"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Reason for cancellation…"
              />
            </div>
            <p style={{ fontSize: 13, color: '#555', marginBottom: 14 }}>Apply the cancellation fee to the guest&apos;s invoice?</p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <button type="button" className="ls-btn ghost" onClick={() => setCancelTarget(null)}>
                Back
              </button>
              <button
                type="button"
                className="ls-btn outline"
                disabled={busyId === cancelTarget._id}
                onClick={async () => {
                  await runAction(
                    () => reservationApi.cancel(cancelTarget._id, cancelReason || 'Cancelled from dashboard', false),
                    'Reservation cancelled (no fee)',
                    cancelTarget._id
                  );
                  setCancelTarget(null);
                }}
              >
                No (Cancel without fee)
              </button>
              <button
                type="button"
                className="ls-btn"
                style={{ background: '#c0392b', color: '#fff' }}
                disabled={busyId === cancelTarget._id}
                onClick={async () => {
                  await runAction(
                    () => reservationApi.cancel(cancelTarget._id, cancelReason || 'Late cancellation from dashboard', true),
                    'Reservation cancelled & fee applied',
                    cancelTarget._id
                  );
                  setCancelTarget(null);
                }}
              >
                Yes (Apply fee &amp; cancel)
              </button>
            </div>
          </div>
        ) : null}
      </Modal>
    </>
  );
}

function CreateReservationModal({ open, onClose, onCreated }) {
  const [form, setForm] = useState({ guestId: '', roomId: '', checkIn: '', checkOut: '', adults: 2, children: 0, source: 'walk_in', specialRequests: '' });
  const [saving, setSaving] = useState(false);

  const { data: guestsData } = useQuery({
    queryKey: ['users-guests-select'],
    queryFn: () => userApi.guestDirectory({ limit: 100 }),
    enabled: open,
  });
  const guests = guestsData?.users || [];

  const { data: roomsData } = useQuery({
    queryKey: ['rooms-inventory-select'],
    queryFn: () => roomApi.inventory({ limit: 100, isActive: 'true' }),
    enabled: open,
  });
  const rooms = roomsData?.rooms || roomsData?.inventory || [];

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await reservationApi.create({
        guestId: form.guestId,
        roomId: form.roomId,
        checkIn: new Date(`${form.checkIn}T15:00:00`).toISOString(),
        checkOut: new Date(`${form.checkOut}T11:00:00`).toISOString(),
        adults: Number(form.adults),
        children: Number(form.children),
        source: form.source,
        specialRequests: form.specialRequests,
      });
      toast.success('Reservation created');
      onCreated();
      onClose();
    } catch {
      // interceptor (409 conflicts include suggestions in message)
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} title="New reservation" onClose={onClose}>
      <form onSubmit={submit}>
        <div className="form-group">
          <label htmlFor="guestId">Guest</label>
          {guests.length ? (
            <select id="guestId" className="form-control" value={form.guestId} onChange={set('guestId')} required>
              <option value="">Select a guest…</option>
              {guests.map((g) => (
                <option key={g._id} value={g._id}>{fullName(g)} — {g.email}</option>
              ))}
            </select>
          ) : (
            <input id="guestId" className="form-control" value={form.guestId} onChange={set('guestId')} placeholder="Guest user ID" required />
          )}
        </div>
        <div className="form-group">
          <label htmlFor="roomId">Room</label>
          <select id="roomId" className="form-control" value={form.roomId} onChange={set('roomId')} required>
            <option value="">Select a room…</option>
            {rooms.map((room) => (
              <option key={room._id} value={room._id}>
                {room.roomNumber} — {room.roomType?.name || ''} ({room.status})
              </option>
            ))}
          </select>
        </div>
        <div className="row g-3">
          <div className="col-6 form-group">
            <label htmlFor="checkIn">Check-in</label>
            <input id="checkIn" type="date" className="form-control" value={form.checkIn} onChange={set('checkIn')} required />
          </div>
          <div className="col-6 form-group">
            <label htmlFor="checkOut">Check-out</label>
            <input id="checkOut" type="date" className="form-control" value={form.checkOut} onChange={set('checkOut')} required />
          </div>
        </div>
        <div className="row g-3">
          <div className="col-4 form-group">
            <label htmlFor="adults">Adults</label>
            <input id="adults" type="number" min="1" max="20" className="form-control" value={form.adults} onChange={set('adults')} />
          </div>
          <div className="col-4 form-group">
            <label htmlFor="children">Children</label>
            <input id="children" type="number" min="0" max="20" className="form-control" value={form.children} onChange={set('children')} />
          </div>
          <div className="col-4 form-group">
            <label htmlFor="source">Source</label>
            <select id="source" className="form-control" value={form.source} onChange={set('source')}>
              {BOOKING_SOURCES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="form-group">
          <label htmlFor="specialRequests">Special requests</label>
          <textarea id="specialRequests" className="form-control" rows={2} value={form.specialRequests} onChange={set('specialRequests')} />
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 16 }}>
          <button type="button" className="ls-btn outline" onClick={onClose}>Cancel</button>
          <button type="submit" className="ls-btn gold" disabled={saving}>{saving ? 'Saving…' : 'Create reservation'}</button>
        </div>
      </form>
    </Modal>
  );
}
