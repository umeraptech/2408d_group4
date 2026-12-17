import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { reservationApi } from '../../api/reservation.api';
import { feedbackApi } from '../../api/feedback.api';
import { useAuth } from '../../hooks/useAuth';
import { formatDate } from '../../utils/format';
import Badge from '../../components/common/Badge';
import KpiCard from '../../components/common/KpiCard';
import Spinner from '../../components/common/Spinner';

export default function GuestDashboard() {
  const { user } = useAuth();

  const { data, isLoading } = useQuery({
    queryKey: ['my-reservations'],
    queryFn: () => reservationApi.mine({ limit: 50 }),
    staleTime: 30_000,
  });
  const { data: feedbackData } = useQuery({
    queryKey: ['feedback-mine-count'],
    queryFn: () => feedbackApi.list({ limit: 100 }),
    staleTime: 30_000,
  });

  const reservations = data?.reservations || [];
  const checkedInStay = useMemo(
    () => reservations.find((r) => r.status === 'checked_in'),
    [reservations]
  );
  const upcoming = useMemo(
    () =>
      reservations
        .filter((r) => ['pending', 'confirmed', 'checked_in'].includes(r.status))
        .sort((a, b) => new Date(a.checkIn) - new Date(b.checkIn)),
    [reservations]
  );
  const nextStay = checkedInStay || upcoming[0];
  const completedStays = reservations.filter((r) => r.status === 'checked_out').length;
  const myFeedback = (feedbackData?.feedback || []).filter((f) => String(f.guest?._id || f.guest) === String(user?._id));
  const avgRating = myFeedback.length
    ? (myFeedback.reduce((s, f) => s + (f.ratings?.overall || 0), 0) / myFeedback.length).toFixed(1)
    : '—';
  const daysUntil = nextStay ? Math.max(0, Math.ceil((new Date(nextStay.checkIn) - Date.now()) / 86400000)) : null;

  if (isLoading) return <Spinner label="Loading your stay…" />;

  return (
    <>
      <div className="ls-page-head">
        <div>
          <h1>Welcome back, {user?.firstName || 'Guest'}</h1>
          <p>Your membership and current stay at a glance.</p>
        </div>
        <div className="actions">
          <Link to="/rooms" className="ls-btn gold">
            <i className="bi bi-search" /> Book a Stay
          </Link>
        </div>
      </div>

      <div className="row g-4">
        <div className="col-lg-4">
          <div className="ls-card" style={{ background: 'linear-gradient(135deg, var(--ls-dark), var(--ls-dark-2))', color: '#fff', height: '100%' }}>
            <small style={{ color: 'var(--ls-gold-soft)', letterSpacing: 2 }}>
              {nextStay ? (nextStay.status === 'checked_in' ? 'CURRENT STAY' : 'NEXT STAY') : 'NO UPCOMING STAY'}
            </small>
            {nextStay ? (
              <>
                <h3 style={{ color: '#fff', fontSize: 20, margin: '8px 0' }}>
                  {nextStay.roomType?.name || 'LuxuryStay'} - Room {nextStay.room?.roomNumber || '—'}
                </h3>
                <p style={{ color: '#cfd2d8', fontSize: 13, marginBottom: 14 }}>
                  {formatDate(nextStay.checkIn)} - {formatDate(nextStay.checkOut)} &middot; {nextStay.nights} night{nextStay.nights === 1 ? '' : 's'}
                </p>
                {nextStay.status === 'checked_in' && nextStay.keyCode ? (
                  <div style={{ background: 'rgba(201, 169, 106, 0.16)', border: '1px solid var(--ls-gold)', borderRadius: 10, padding: 14, marginBottom: 12, textAlign: 'center' }}>
                    <span className="ls-badge gold" style={{ marginBottom: 8 }}>
                      Your Room Key: {nextStay.keyCode}
                    </span>
                    <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: 6, color: '#fff', margin: '4px 0' }}>
                      {nextStay.keyCode}
                    </div>
                    <div style={{ fontSize: 12, color: '#e6dcc8' }}>
                      Use this code to access your room
                    </div>
                  </div>
                ) : null}
                <div style={{ background: 'rgba(255,255,255,.08)', borderRadius: 8, padding: 12, marginBottom: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#cfd2d8', marginBottom: 4 }}>
                    <span>Days until check-in</span>
                    <strong style={{ color: '#fff' }}>{daysUntil} day{daysUntil === 1 ? '' : 's'}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#cfd2d8' }}>
                    <span>Booking ID</span>
                    <strong style={{ color: '#fff' }}>{nextStay.bookingId}</strong>
                  </div>
                </div>
                <div style={{ marginBottom: 12 }}>
                  <Badge status={nextStay.status} />
                </div>
                <Link to="/guest/bookings" className="ls-btn gold sm w-100" style={{ textAlign: 'center' }}>
                  View booking details
                </Link>
              </>
            ) : (
              <>
                <h3 style={{ color: '#fff', fontSize: 20, margin: '8px 0' }}>Plan your next escape</h3>
                <p style={{ color: '#cfd2d8', fontSize: 13, marginBottom: 14 }}>
                  Browse rooms &amp; suites and reserve in under a minute.
                </p>
                <Link to="/rooms" className="ls-btn gold sm w-100" style={{ textAlign: 'center' }}>
                  Browse rooms
                </Link>
              </>
            )}
          </div>
        </div>

        <div className="col-lg-8">
          <div className="row g-3">
            <div className="col-md-6">
              <KpiCard label="Total Stays" value={completedStays} icon="bi-house-heart" meta="completed stays" />
            </div>
            <div className="col-md-6">
              <KpiCard label="Reward Points" value={(user?.rewardPoints || 0).toLocaleString()} icon="bi-stars" meta="earned with LuxuryStay" />
            </div>
            <div className="col-md-6">
              <KpiCard
                label="Membership"
                value={(user?.membershipTier || 'silver').charAt(0).toUpperCase() + (user?.membershipTier || 'silver').slice(1)}
                icon="bi-award"
                meta="member tier"
              />
            </div>
            <div className="col-md-6">
              <KpiCard label="Avg Rating Given" value={`${avgRating} ★`} icon="bi-star" meta={`${myFeedback.length} review${myFeedback.length === 1 ? '' : 's'}`} />
            </div>
          </div>

          <div className="ls-card" style={{ marginTop: 18 }}>
            <div className="ls-card-head">
              <h3>Recent bookings</h3>
              <div className="tools">
                <Link to="/guest/bookings">All bookings</Link>
              </div>
            </div>
            {reservations.length === 0 ? (
              <p style={{ fontSize: 13, color: '#8a8f99' }}>No bookings yet — your stays will appear here.</p>
            ) : (
              reservations.slice(0, 4).map((r) => (
                <div key={r._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid #f0eee8' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>
                      {r.roomType?.name || 'Room'} · Room {r.room?.roomNumber || '—'}
                    </div>
                    <div style={{ fontSize: 12, color: '#8a8f99' }}>
                      {formatDate(r.checkIn)} → {formatDate(r.checkOut)} · {r.bookingId}
                    </div>
                  </div>
                  <Badge status={r.status} />
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </>
  );
}
