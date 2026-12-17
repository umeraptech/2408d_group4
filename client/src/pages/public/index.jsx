import { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { roomApi } from '../../api/room.api';
import { reservationApi } from '../../api/reservation.api';
import { useAuth } from '../../hooks/useAuth';
import { formatMoney } from '../../utils/format';

const FALLBACK_IMAGES = ['/img/rooms/1.jpg', '/img/rooms/2.jpg', '/img/rooms/3.jpg', '/img/rooms/4.jpg', '/img/rooms/5.jpg', '/img/rooms/6.jpg'];

export function typeImage(type, index = 0) {
  const url = type?.images?.[0]?.url;
  return url || FALLBACK_IMAGES[index % FALLBACK_IMAGES.length];
}

function QtyButtons({ label, value, onChange, fieldId }) {
  return (
    <div>
      <div className="qty-buttons mb-3 version_2">
        <input type="button" value="+" className="qtyplus" onClick={() => onChange(Math.min(10, value + 1))} aria-label={`Increase ${label}`} />
        <input
          type="text"
          id={fieldId}
          value={value}
          className="qty form-control"
          placeholder={label}
          readOnly
          aria-label={label}
        />
        <input type="button" value="-" className="qtyminus" onClick={() => onChange(Math.max(0, value - 1))} aria-label={`Decrease ${label}`} />
      </div>
    </div>
  );
}

const PENDING_BOOKING_KEY = 'ls_pending_booking';

export default function Home() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAuthenticated } = useAuth();
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [roomTypeId, setRoomTypeId] = useState('');
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [booking, setBooking] = useState(false);
  const heroWrapperRef = useRef(null);
  const checkInRef = useRef(null);
  const checkOutRef = useRef(null);

  const todayStr = new Date().toISOString().split('T')[0];

  const openDatePicker = (ref) => {
    const input = ref.current;
    if (!input) return;
    try {
      if (typeof input.showPicker === 'function') {
        input.showPicker();
      }
    } catch {
      // Fallback to focus for browsers blocking programmatic showPicker
    }
    input.focus();
  };

  useEffect(() => {
    const fromState = location.state?.bookingData;
    let saved = fromState || null;
    if (!saved) {
      try {
        const raw = sessionStorage.getItem(PENDING_BOOKING_KEY);
        if (raw) saved = JSON.parse(raw);
      } catch {
        saved = null;
      }
    }
    if (saved) {
      if (saved.checkIn) setCheckIn(saved.checkIn);
      if (saved.checkOut) setCheckOut(saved.checkOut);
      if (saved.roomTypeId !== undefined) setRoomTypeId(saved.roomTypeId);
      if (saved.adults != null) setAdults(Number(saved.adults) || 2);
      if (saved.children != null) setChildren(Number(saved.children) || 0);
      try {
        sessionStorage.removeItem(PENDING_BOOKING_KEY);
      } catch {
        // ignore storage errors
      }
    }
  }, [location.state]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (heroWrapperRef.current) {
        heroWrapperRef.current.classList.add('is-transitioned');
      }
    }, 100);
    return () => clearTimeout(timer);
  }, []);

  const { data } = useQuery({
    queryKey: ['room-types-public'],
    queryFn: () => roomApi.listTypes(),
    staleTime: 60_000,
  });
  const roomTypes = data?.roomTypes || [];

  const handleBooking = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      const bookingData = { checkIn, checkOut, roomTypeId, adults, children };
      try {
        sessionStorage.setItem(PENDING_BOOKING_KEY, JSON.stringify(bookingData));
      } catch {
        // ignore storage errors
      }
      toast('Please sign in to check availability and book a room');
      navigate('/login', { state: { from: '/', bookingData } });
      return;
    }
    if (user?.role !== 'guest') {
      toast.error('Bookings are made from a guest account. Please sign in as a guest.');
      return;
    }
    if (!checkIn || !checkOut) {
      toast.error('Please select check-in and check-out dates');
      return;
    }
    if (checkOut <= checkIn) {
      toast.error('Check-out date must be after check-in date');
      return;
    }
    setBooking(true);
    try {
      const availability = await roomApi.availability({
        checkIn: new Date(`${checkIn}T15:00:00`).toISOString(),
        checkOut: new Date(`${checkOut}T11:00:00`).toISOString(),
        guests: adults + children,
        ...(roomTypeId ? { roomType: roomTypeId } : {}),
      });
      const available = availability?.available || [];
      if (!available.length) {
        toast.error('No rooms are available for those dates — try different dates.');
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
      // interceptor toast
    } finally {
      setBooking(false);
    }
  };

  return (
    <>
      {/* Hero with booking form */}
      <div className="hero with-form full-height">
        <img className="jarallax-img kenburns" src="/img/hero_home_1.jpg" alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
        <div ref={heroWrapperRef} className="wrapper opacity-mask d-flex align-items-md-center align-items-end justify-content-center animate_hero" data-opacity-mask="rgba(0, 0, 0, 0.7)">
          <div className="container">
            <div className="row justify-content-between align-items-center">
              <div className="col-lg-6 order-lg-2">
                <small className="slide-animated one">Luxury Hotel Experience</small>
                <h3 className="slide-animated two">
                  A unique Experience
                  <br />
                  where to stay
                </h3>
                <div className="slide-animated three">
                  <Link className="btn_1 outline white mt-3" to="/rooms">
                    View Rooms &amp; Suites
                  </Link>
                </div>
              </div>
              <div className="col-lg-5 order-lg-1 p-md-2 p-0">
                <div className="form_wp slide-animated three">
                  <form id="bookingform" autoComplete="off" onSubmit={handleBooking}>
                    <div>
                      <div className="row g-3">
                        <div className="col-lg-6">
                          <label htmlFor="checkin_booking" style={{ fontSize: 11, color: '#e5e0d5', marginBottom: 4, display: 'block' }}>Check-in</label>
                          <div className="form-group with-icon">
                            <input
                              ref={checkInRef}
                              className="form-control"
                              type="date"
                              id="checkin_booking"
                              aria-label="Check-in date"
                              min={todayStr}
                              value={checkIn}
                              onChange={(e) => {
                                const val = e.target.value;
                                setCheckIn(val);
                                if (checkOut && val && checkOut <= val) setCheckOut('');
                              }}
                            />
                            <i
                              className="bi bi-calendar2"
                              role="button"
                              tabIndex={0}
                              aria-label="Select check-in date"
                              style={{ cursor: 'pointer', zIndex: 3 }}
                              onClick={() => openDatePicker(checkInRef)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  openDatePicker(checkInRef);
                                }
                              }}
                            />
                          </div>
                        </div>
                        <div className="col-lg-6">
                          <label htmlFor="checkout_booking" style={{ fontSize: 11, color: '#e5e0d5', marginBottom: 4, display: 'block' }}>Check-out</label>
                          <div className="form-group with-icon">
                            <input
                              ref={checkOutRef}
                              className="form-control"
                              type="date"
                              id="checkout_booking"
                              aria-label="Check-out date"
                              min={checkIn || todayStr}
                              value={checkOut}
                              onChange={(e) => setCheckOut(e.target.value)}
                            />
                            <i
                              className="bi bi-calendar2"
                              role="button"
                              tabIndex={0}
                              aria-label="Select check-out date"
                              style={{ cursor: 'pointer', zIndex: 3 }}
                              onClick={() => openDatePicker(checkOutRef)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  openDatePicker(checkOutRef);
                                }
                              }}
                            />
                          </div>
                        </div>
                        <div className="col-12">
                          <div className="custom_select">
                            <select
                              className="wide mb-3 form-control"
                              name="rooms_booking"
                              id="rooms_booking"
                              value={roomTypeId}
                              onChange={(e) => setRoomTypeId(e.target.value)}
                              aria-label="Select room type"
                            >
                              <option value="">Any room type</option>
                              {roomTypes.map((t) => (
                                <option key={t._id} value={t._id}>
                                  {t.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </div>
                      <div className="row g-3">
                        <div className="col-6">
                          <QtyButtons label="Adults" fieldId="adults_booking" value={adults} onChange={setAdults} />
                        </div>
                        <div className="col-6">
                          <QtyButtons label="Children" fieldId="childs_booking" value={children} onChange={setChildren} />
                        </div>
                      </div>
                      <div className="row">
                        <div className="col-lg-12">
                          <div className="form-group with-icon mb-3">
                            <input
                              type="text"
                              className="form-control"
                              placeholder="Full Name"
                              value={user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() : ''}
                              readOnly
                            />
                            <i className="bi bi-person" />
                          </div>
                        </div>
                        <div className="col-lg-12">
                          <div className="form-group with-icon mb-3">
                            <input
                              type="email"
                              className="form-control"
                              placeholder="Email"
                              value={user?.email || ''}
                              readOnly
                            />
                            <i className="bi bi-envelope" />
                          </div>
                        </div>
                      </div>
                    </div>
                    <hr style={{ opacity: 0.4 }} />
                    <div className="text-end">
                      <input className="btn_1" type="submit" value={booking ? 'Checking…' : 'Check Availability'} id="submit-booking" disabled={booking} />
                    </div>
                  </form>
                  <div id="message-booking" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Intro / about teaser */}
      <div className="container margin_120_95" id="first_section">
        <div className="row justify-content-between align-items-center">
          <div className="col-lg-4">
            <small>About LuxuryStay</small>
            <h2>A haven of refined comfort &amp; timeless service</h2>
          </div>
          <div className="col-lg-7">
            <div className="pinned-image rounded_container pinned-image--small mb-4">
              <div className="pinned-image__container">
                <img src="/img/home_1.jpg" alt="" />
              </div>
            </div>
            <p>
              Nestled in the heart of the city, LuxuryStay Hospitality blends architectural grandeur with intimate,
              intuitive service. Every detail — from the bespoke furnishings to the curated art collection — is
              designed to make each stay feel personal, serene, and quietly extraordinary.
            </p>
            <p className="text-end">
              <Link to="/about" className="btn_1 mt-1 outline">Discover More</Link>
            </p>
          </div>
        </div>
      </div>

      {/* Rooms showcase — live from API */}
      <div className="bg_white">
        <div className="container margin_120_95">
          <div className="title mb-3">
            <small>Rooms &amp; Suites</small>
            <h2>Where every stay feels tailored</h2>
          </div>
          <div className="row justify-content-center">
            {roomTypes.slice(0, 3).map((type, idx) => (
              <div className="col-xl-4 col-lg-6 col-md-6" key={type._id}>
                <Link to={`/rooms/${type._id}`} className="box_contents">
                  <figure>
                    <img src={typeImage(type, idx)} alt={type.name} />
                  </figure>
                </Link>
                <div className="room_grid_item">
                  <div className="info">
                    <div className="cat">{type.category || 'LuxuryStay'}</div>
                    <h3>{type.name}</h3>
                    <p className="price">
                      {formatMoney(type.basePrice)} <small>/ night</small>
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <p className="text-end">
            <Link to="/rooms" className="btn_1 outline mt-4">View all Rooms</Link>
          </p>
        </div>
      </div>

      {/* Amenities */}
      <div className="container margin_120_95">
        <div className="title mb-3">
          <small>The LuxuryStay experience</small>
          <h2>Curated amenities &amp; services</h2>
        </div>
        <div className="row">
          <div className="col-lg-3 col-md-6">
            <div className="ls-card" style={{ textAlign: 'center' }}>
              <div className="kpi-icon" style={{ margin: '0 auto 14px' }}><i className="bi bi-cup-hot" /></div>
              <h3 style={{ fontSize: 16 }}>Fine Dining</h3>
              <p style={{ fontSize: 13, color: '#8a8f99' }}>Three signature restaurants with Michelin-trained chefs.</p>
            </div>
          </div>
          <div className="col-lg-3 col-md-6">
            <div className="ls-card" style={{ textAlign: 'center' }}>
              <div className="kpi-icon" style={{ margin: '0 auto 14px' }}><i className="bi bi-flower1" /></div>
              <h3 style={{ fontSize: 16 }}>Wellness Spa</h3>
              <p style={{ fontSize: 13, color: '#8a8f99' }}>Award-winning spa, sauna, and heated infinity pool.</p>
            </div>
          </div>
          <div className="col-lg-3 col-md-6">
            <div className="ls-card" style={{ textAlign: 'center' }}>
              <div className="kpi-icon" style={{ margin: '0 auto 14px' }}><i className="bi bi-car-front" /></div>
              <h3 style={{ fontSize: 16 }}>Concierge</h3>
              <p style={{ fontSize: 13, color: '#8a8f99' }}>24-hour concierge, valet &amp; private transfers.</p>
            </div>
          </div>
          <div className="col-lg-3 col-md-6">
            <div className="ls-card" style={{ textAlign: 'center' }}>
              <div className="kpi-icon" style={{ margin: '0 auto 14px' }}><i className="bi bi-shield-check" /></div>
              <h3 style={{ fontSize: 16 }}>Privacy</h3>
              <p style={{ fontSize: 13, color: '#8a8f99' }}>Discreet security and exclusive floor access.</p>
            </div>
          </div>
        </div>
      </div>

      {/* News & Events */}
      <div className="bg_white">
        <div className="container margin_120_95">
          <div className="title mb-3">
            <small>The LuxuryStay experience</small>
            <h2>News &amp; Events</h2>
          </div>
          <div className="row justify-content-center home">
            <div className="item col-xl-4 col-lg-6">
              <Link to="/news" className="box_contents">
                <figure>
                  <img src="/img/blog-1.jpg" alt="" className="img-fluid" />
                  <em>11 Dec</em>
                </figure>
                <div className="wrapper">
                  <small>Travel<span></span></small>
                  <h2>The LuxuryStay Winter Escape Collection 2025</h2>
                  <em>Read more</em>
                </div>
              </Link>
            </div>
            <div className="item col-xl-4 col-lg-6">
              <Link to="/news" className="box_contents">
                <figure>
                  <img src="/img/blog-3.jpg" alt="" className="img-fluid" />
                  <em>24 Dec</em>
                </figure>
                <div className="wrapper">
                  <small>Event<span></span></small>
                  <h2>Sommelier&apos;s Table: A truffle &amp; vintage dinner</h2>
                  <em>Read more</em>
                </div>
              </Link>
            </div>
            <div className="item col-xl-4 col-lg-6">
              <Link to="/news" className="box_contents">
                <figure>
                  <img src="/img/blog-2.jpg" alt="" className="img-fluid" />
                  <em>21 Dec</em>
                </figure>
                <div className="wrapper">
                  <small>Spa<span></span></small>
                  <h2>Introducing the Alpine Renewal Ritual</h2>
                  <em>Read more</em>
                </div>
              </Link>
            </div>
          </div>
          <p className="text-end">
            <Link to="/news" className="btn_1 outline mt-2">View all News</Link>
          </p>
        </div>
      </div>
    </>
  );
}
