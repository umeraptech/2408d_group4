import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { reservationApi } from '../../api/reservation.api';
import { formatDate, formatMoney } from '../../utils/format';
import Badge from '../../components/common/Badge';
import Spinner from '../../components/common/Spinner';
import EmptyState from '../../components/common/EmptyState';
import { useAuth } from '../../hooks/useAuth';

export default function BookingConfirmation() {
  const { id } = useParams();
  const { isAuthenticated } = useAuth();

  const { data, isLoading, isError } = useQuery({
    queryKey: ['reservation', id],
    queryFn: () => reservationApi.get(id),
    enabled: isAuthenticated && Boolean(id),
  });

  const reservation = data?.reservation;

  return (
    <div className="container margin_120_95">
      <div className="row justify-content-center">
        <div className="col-lg-7">
          <div className="ls-card" style={{ textAlign: 'center', padding: '40px 30px' }}>
            <i className="bi bi-clock-history" style={{ fontSize: 52, color: '#978667', display: 'block', marginBottom: 16 }} />
            <h2>Booking Request Submitted</h2>
            <p style={{ color: '#555', marginBottom: 18 }}>
              Your booking request has been submitted. Our team will confirm your reservation shortly. You can track the status in your Guest Portal.
            </p>
            {!isAuthenticated ? (
              <p style={{ color: '#8a8f99' }}>
                <Link to="/login">Sign in</Link> to view your booking status in the Guest Portal.
              </p>
            ) : isLoading ? (
              <Spinner label="Loading your booking…" />
            ) : isError || !reservation ? (
              <EmptyState icon="bi-exclamation-circle" title="Booking not found" text="We could not load this booking for your account." />
            ) : (
              <>
                <p style={{ color: '#555' }}>
                  Booking <strong>{reservation.bookingId || '—'}</strong> is <Badge status={reservation.status} />.
                </p>
                <div style={{ textAlign: 'left', fontSize: 14, marginTop: 20 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f0eee8' }}>
                    <span>Room</span>
                    <strong>
                      {reservation.roomType?.name || 'Room'} — {reservation.room?.roomNumber || ''}
                    </strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f0eee8' }}>
                    <span>Check-in</span>
                    <strong>{formatDate(reservation.checkIn)}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f0eee8' }}>
                    <span>Check-out</span>
                    <strong>{formatDate(reservation.checkOut)}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f0eee8' }}>
                    <span>Guests</span>
                    <strong>
                      {reservation.adults || 1} adult{(reservation.adults || 1) === 1 ? '' : 's'}
                      {reservation.children ? `, ${reservation.children} child${reservation.children === 1 ? '' : 'ren'}` : ''}
                    </strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0' }}>
                    <span>Total</span>
                    <strong>{formatMoney(reservation.totalAmount)}</strong>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 12, justifyContent: 'center', marginTop: 22, flexWrap: 'wrap' }}>
                  <Link to="/guest/bookings" className="btn_1">
                    View in Guest Portal
                  </Link>
                  <Link to="/" className="btn_1 outline">
                    Back to Home
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
