import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { roomApi } from '../../api/room.api';
import { reservationApi } from '../../api/reservation.api';
import { useAuth } from '../../hooks/useAuth';
import { formatMoney } from '../../utils/format';
import { typeImage } from './index';
import Spinner from '../../components/common/Spinner';
import EmptyState from '../../components/common/EmptyState';

export default function RoomDetail() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const [checkIn, setCheckIn] = useState(params.get('checkIn') || '');
  const [checkOut, setCheckOut] = useState(params.get('checkOut') || '');
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [booking, setBooking] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['room-types-public'],
    queryFn: () => roomApi.listTypes(),
    staleTime: 60_000,
  });
  const roomTypes = data?.roomTypes || [];
  const type = roomTypes.find((t) => String(t._id) === String(id));

  if (isLoading) {
    return (
      <div className="container margin_120_95">
        <Spinner label="Loading room…" />
      </div>
    );
  }

  if (!type) {
    return (
      <div className="container margin_120_95">
        <EmptyState icon="bi-search" title="Room not found" text="This room type is no longer published." />
      </div>
    );
  }

  const handleBook = async (e) => {
    e.preventDefault();
    if (!checkIn || !checkOut) {
      toast.error('Please select your dates');
      return;
    }
    if (!isAuthenticated) {
      toast('Please sign in to check availability and book a room');
      navigate('/login', { state: { from: `/rooms/${id}` } });
      return;
    }
    if (user?.role !== 'guest') {
      toast.error('Bookings are made from a guest account. Please sign in as a guest.');
      return;
    }
    setBooking(true);
    try {
      const availability = await roomApi.availability({
        checkIn: new Date(`${checkIn}T15:00:00`).toISOString(),
        checkOut: new Date(`${checkOut}T11:00:00`).toISOString(),
        guests: adults + children,
        roomType: type._id,
      });
      const available = availability?.available || [];
      if (!available.length) {
        toast.error('No rooms of this type are available for those dates.');
        return;
      }
      const created = await reservationApi.create({
        roomId: String(available[0]._id),
        checkIn: new Date(`${checkIn}T15:00:00`).toISOString(),
        checkOut: new Date(`${checkOut}T11:00:00`).toISOString(),
        adults,
        children,
      });
      toast.success('Booking request submitted!');
      navigate(`/booking-confirmation/${created.reservation._id}`);
    } catch {
      // interceptor toast (409 suggestions surfaced in message)
    } finally {
      setBooking(false);
    }
  };

  return (
    <>
      <div className="hero small">
        <img src={typeImage(type, 0)} alt={type.name} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
        <div className="wrapper opacity-mask d-flex align-items-center justify-content-center" data-opacity-mask="rgba(0, 0, 0, 0.55)">
          <div className="container">
            <small className="slide-animated one">{type.category || 'LuxuryStay'}</small>
            <h3 className="slide-animated two">{type.name}</h3>
          </div>
        </div>
      </div>

      <div className="container margin_120_95">
        <div className="row g-4">
          <div className="col-lg-8">
            <div className="pinned-image rounded_container mb-4">
              <div className="pinned-image__container">
                <img src={typeImage(type, 1)} alt={type.name} />
              </div>
            </div>
            <div style={{ fontSize: 13, color: '#8a8f99', marginBottom: 12 }}>
              <i className="bi bi-bed" /> {type.bedConfiguration || 'King bed'} &nbsp;{' '}
              <i className="bi bi-person" /> Up to {type.capacity} guests
              {type.size ? (
                <>
                  {' '}&nbsp; <i className="bi bi-aspect-ratio" /> {type.size} m²
                </>
              ) : null}
            </div>
            <p>
              {type.description ||
                `Experience the ${type.name} at LuxuryStay — bespoke furnishings, curated art and intuitive service designed for a serene, personal stay.`}
            </p>
            {(type.amenities || []).length ? (
              <>
                <h4 style={{ marginTop: 24 }}>Amenities</h4>
                <ul>
                  {type.amenities.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </>
            ) : null}
          </div>

          <div className="col-lg-4">
            <div className="ls-card">
              <p className="price" style={{ fontSize: 26 }}>
                {formatMoney(type.basePrice)} <small>/ night</small>
              </p>
              <form onSubmit={handleBook}>
                <div className="form-group">
                  <label htmlFor="checkIn">Check-in</label>
                  <input id="checkIn" type="date" className="form-control" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label htmlFor="checkOut">Check-out</label>
                  <input id="checkOut" type="date" className="form-control" value={checkOut} onChange={(e) => setCheckOut(e.target.value)} required />
                </div>
                <div className="row g-3">
                  <div className="col-6 form-group">
                    <label htmlFor="adults">Adults</label>
                    <input
                      id="adults"
                      type="number"
                      min="1"
                      max="10"
                      className="form-control"
                      value={adults}
                      onChange={(e) => setAdults(Math.max(1, Number(e.target.value) || 1))}
                    />
                  </div>
                  <div className="col-6 form-group">
                    <label htmlFor="children">Children</label>
                    <input
                      id="children"
                      type="number"
                      min="0"
                      max="10"
                      className="form-control"
                      value={children}
                      onChange={(e) => setChildren(Math.max(0, Number(e.target.value) || 0))}
                    />
                  </div>
                </div>
                <button type="submit" className="btn_1 w-100" disabled={booking}>
                  {booking ? 'Reserving…' : 'Reserve Now'}
                </button>
                <p style={{ fontSize: 12, color: '#8a8f99', marginTop: 10 }}>
                  Free cancellation until 48 hours before check-in. Taxes &amp; fees calculated at confirmation.
                </p>
              </form>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
