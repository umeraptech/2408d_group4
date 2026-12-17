import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { roomApi } from '../../api/room.api';
import { formatMoney } from '../../utils/format';
import Spinner from '../../components/common/Spinner';
import EmptyState from '../../components/common/EmptyState';

export default function Rooms() {
  const [params] = useSearchParams();
  const [sort, setSort] = useState('recommended');
  const [checkIn, setCheckIn] = useState(params.get('checkIn') || '');
  const [checkOut, setCheckOut] = useState(params.get('checkOut') || '');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [maxPrice, setMaxPrice] = useState(5000);
  const [appliedDates, setAppliedDates] = useState({
    checkIn: params.get('checkIn') || '',
    checkOut: params.get('checkOut') || '',
  });

  const { data, isLoading } = useQuery({
    queryKey: ['room-types-public'],
    queryFn: () => roomApi.listTypes(),
    staleTime: 60_000,
  });
  const roomTypes = useMemo(() => data?.roomTypes || [], [data]);

  const categories = useMemo(
    () => Array.from(new Set(roomTypes.map((t) => t.category).filter(Boolean))),
    [roomTypes]
  );

  const highestPrice = useMemo(() => {
    const prices = roomTypes.map((t) => Number(t.basePrice) || 0);
    return Math.max(2000, ...prices);
  }, [roomTypes]);

  const { data: availability } = useQuery({
    queryKey: ['availability', appliedDates.checkIn, appliedDates.checkOut],
    queryFn: () =>
      roomApi.availability({
        checkIn: new Date(`${appliedDates.checkIn}T15:00:00`).toISOString(),
        checkOut: new Date(`${appliedDates.checkOut}T11:00:00`).toISOString(),
      }),
    enabled: Boolean(appliedDates.checkIn && appliedDates.checkOut && appliedDates.checkOut > appliedDates.checkIn),
    staleTime: 30_000,
  });

  const availableTypeIds = useMemo(() => {
    if (!availability) return null;
    return new Set((availability.available || []).map((r) => String(r.roomType?._id || r.roomType)));
  }, [availability]);

  const visible = useMemo(() => {
    let list = availableTypeIds ? roomTypes.filter((t) => availableTypeIds.has(String(t._id))) : [...roomTypes];
    if (categoryFilter) {
      list = list.filter((t) => (t.category || '').toLowerCase() === categoryFilter.toLowerCase());
    }
    list = list.filter((t) => (Number(t.basePrice) || 0) <= maxPrice);
    if (sort === 'price-asc') list.sort((a, b) => a.basePrice - b.basePrice);
    if (sort === 'price-desc') list.sort((a, b) => b.basePrice - a.basePrice);
    if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
    return list;
  }, [roomTypes, sort, availableTypeIds, categoryFilter, maxPrice]);

  const bookingQuery =
    appliedDates.checkIn && appliedDates.checkOut
      ? `?checkIn=${appliedDates.checkIn}&checkOut=${appliedDates.checkOut}`
      : '';

  const handleApplyFilters = (e) => {
    e.preventDefault();
    if (checkIn && checkOut && checkOut > checkIn) {
      setAppliedDates({ checkIn, checkOut });
    } else if (!checkIn && !checkOut) {
      setAppliedDates({ checkIn: '', checkOut: '' });
    }
  };

  const resetFilters = () => {
    setCheckIn('');
    setCheckOut('');
    setAppliedDates({ checkIn: '', checkOut: '' });
    setCategoryFilter('');
    setMaxPrice(highestPrice);
    setSort('recommended');
  };

  return (
    <>
      <div className="hero_in hotels">
        <div
          className="wrapper opacity-mask d-flex align-items-center justify-content-center"
          data-opacity-mask="rgba(0, 0, 0, 0.6)"
        >
          <div className="container">
            <div className="main_info">
              <small>Accommodations</small>
              <h1>Rooms &amp; Suites</h1>
            </div>
          </div>
        </div>
        <img className="jarallax-img" src="/img/heroes/rooms-hero.jpg" alt="Rooms & Suites" />
      </div>

      <div className="container margin_120_95">
        <div className="row">
          <aside className="col-lg-3 mb-4" id="sidebar">
            <form className="ls-card" onSubmit={handleApplyFilters}>
              <h3>Filter Rooms</h3>
              <div className="ls-form-group">
                <label htmlFor="filterCheckIn">Check-in</label>
                <input
                  id="filterCheckIn"
                  type="date"
                  className="form-control"
                  value={checkIn}
                  onChange={(e) => setCheckIn(e.target.value)}
                />
              </div>
              <div className="ls-form-group">
                <label htmlFor="filterCheckOut">Check-out</label>
                <input
                  id="filterCheckOut"
                  type="date"
                  className="form-control"
                  value={checkOut}
                  min={checkIn || undefined}
                  onChange={(e) => setCheckOut(e.target.value)}
                />
              </div>
              <div className="ls-form-group">
                <label htmlFor="filterCategory">Room Type</label>
                <select
                  id="filterCategory"
                  className="form-control"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                >
                  <option value="">All Types</option>
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>
              <div className="ls-form-group">
                <label htmlFor="filterMaxPrice">Max Price / night</label>
                <input
                  id="filterMaxPrice"
                  type="range"
                  className="form-range"
                  min="100"
                  max={highestPrice}
                  step="50"
                  value={Math.min(maxPrice, highestPrice)}
                  onChange={(e) => setMaxPrice(Number(e.target.value))}
                />
                <small style={{ color: '#8a8f99' }}>{formatMoney(maxPrice)}</small>
              </div>
              <button type="submit" className="ls-btn gold w-100">Apply Filters</button>
              <button
                type="button"
                className="ls-btn ghost w-100"
                style={{ marginTop: 8, justifyContent: 'center' }}
                onClick={resetFilters}
              >
                Reset
              </button>
            </form>
          </aside>

          <div className="col-lg-9">
            <div className="ls-filter">
              <span style={{ fontWeight: 600 }}>
                {visible.length} room type{visible.length === 1 ? '' : 's'} available
              </span>
              {appliedDates.checkIn && appliedDates.checkOut ? (
                <span style={{ fontSize: 13, color: '#8a8f99' }}>
                  Stay {appliedDates.checkIn} → {appliedDates.checkOut}
                </span>
              ) : null}
              <span className="spacer" />
              <select
                className="ls-input"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                aria-label="Sort rooms"
              >
                <option value="recommended">Sort: Recommended</option>
                <option value="price-asc">Price ↑</option>
                <option value="price-desc">Price ↓</option>
                <option value="name">Name A–Z</option>
              </select>
            </div>

            {isLoading ? (
              <Spinner label="Loading rooms…" />
            ) : visible.length === 0 ? (
              <EmptyState
                icon="bi-door-closed"
                title="No rooms available"
                text={availableTypeIds ? 'Nothing is free for those dates. Try different dates.' : 'No room types match your filters.'}
              />
            ) : (
              <div className="row g-4">
                {visible.map((type) => {
                  const photoUrl = type.images?.[0]?.url || '';
                  return (
                    <div className="col-lg-6 col-md-6" key={type._id}>
                      <div className="room_grid_item">
                        <figure>
                          {photoUrl ? (
                            <img
                              src={photoUrl}
                              alt={type.name}
                              style={{ height: 240, objectFit: 'cover' }}
                            />
                          ) : (
                            <div
                              style={{
                                height: 240,
                                background: '#eceef1',
                                color: '#8a8f99',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 6,
                                fontSize: 13,
                              }}
                            >
                              <i className="bi bi-image" style={{ fontSize: 28 }} />
                              <span>No image available</span>
                            </div>
                          )}
                        </figure>
                        <div className="info">
                          <div className="cat">{type.category || 'LuxuryStay'}</div>
                          <h3>{type.name}</h3>
                          <div style={{ fontSize: 12, color: '#8a8f99', marginBottom: 8 }}>
                            <i className="bi bi-bed" /> {type.bedConfiguration || 'King'} &nbsp;{' '}
                            <i className="bi bi-person" /> {type.capacity} guest{type.capacity === 1 ? '' : 's'}
                            {type.availableCount != null ? (
                              <>
                                {' '}&nbsp; <i className="bi bi-door-open" /> {type.availableCount} available today
                              </>
                            ) : null}
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <p className="price" style={{ margin: 0 }}>
                              {formatMoney(type.basePrice)} <small>/ night</small>
                            </p>
                            <Link to={`/rooms/${type._id}${bookingQuery}`} className="ls-btn sm gold">
                              Book
                            </Link>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
