import { Link } from 'react-router-dom';

export default function Restaurant() {
  return (
    <>
      {/* Hero */}
      <div className="hero small">
        <img src="/img/heroes/restaurant-hero.jpg" alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
        <div className="wrapper opacity-mask d-flex align-items-center justify-content-center" data-opacity-mask="rgba(0, 0, 0, 0.55)">
          <div className="container">
            <small className="slide-animated one">Dining &amp; Wellness</small>
            <h3 className="slide-animated two">Restaurant &amp; Spa</h3>
          </div>
        </div>
      </div>

      {/* Three restaurants */}
      <div className="container margin_120_95">
        <div className="title mb-5">
          <small>Culinary</small>
          <h2>Three signature restaurants</h2>
        </div>
        <div className="row g-4">
          <div className="col-lg-4">
            <div className="room_grid_item">
              <figure><img src="/img/blog-1.jpg" alt="" /></figure>
              <div className="info">
                <div className="cat">Fine Dining</div>
                <h3>Aurum</h3>
                <p style={{ fontSize: 13, color: '#555' }}>
                  A two-Michelin-star tasting menu celebrating seasonal produce.
                </p>
                <p className="price">From $180 <small>/ person</small></p>
              </div>
            </div>
          </div>
          <div className="col-lg-4">
            <div className="room_grid_item">
              <figure><img src="/img/blog-2.jpg" alt="" /></figure>
              <div className="info">
                <div className="cat">All-Day Dining</div>
                <h3>The Terrace</h3>
                <p style={{ fontSize: 13, color: '#555' }}>
                  Mediterranean-inspired plates overlooking the gardens.
                </p>
                <p className="price">From $45 <small>/ person</small></p>
              </div>
            </div>
          </div>
          <div className="col-lg-4">
            <div className="room_grid_item">
              <figure><img src="/img/blog-3.jpg" alt="" /></figure>
              <div className="info">
                <div className="cat">Lounge</div>
                <h3>The Velvet Bar</h3>
                <p style={{ fontSize: 13, color: '#555' }}>
                  Rare spirits, vintage champagne, live piano nightly.
                </p>
                <p className="price">From $28 <small>/ cocktail</small></p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Spa section */}
      <div className="bg_white">
        <div className="container margin_120_95">
          <div className="row align-items-center">
            <div className="col-lg-6">
              <small>Wellness</small>
              <h2>The Spa at LuxuryStay</h2>
              <p>
                A serene 800 m² sanctuary featuring nine private treatment suites, a Himalayan salt sauna,
                an indoor heated infinity pool, and a fully equipped movement studio. Our therapists blend
                Eastern and Western traditions into rituals designed around your stay.
              </p>
              <ul style={{ listStyle: 'none', padding: 0, fontSize: 14 }}>
                <li style={{ padding: '8px 0' }}><i className="bi bi-check2 text-gold"></i> Signature Alpine Renewal Ritual (90 min)</li>
                <li style={{ padding: '8px 0' }}><i className="bi bi-check2 text-gold"></i> Couples' suite with private plunge pool</li>
                <li style={{ padding: '8px 0' }}><i className="bi bi-check2 text-gold"></i> Daily yoga &amp; breathwork classes</li>
                <li style={{ padding: '8px 0' }}><i className="bi bi-check2 text-gold"></i> Hair salon &amp; barber services</li>
              </ul>
              <Link to="/guest/bookings" className="btn_1 mt-3 outline">Reserve a Treatment</Link>
            </div>
            <div className="col-lg-6">
              <div className="pinned-image rounded_container pinned-image--small">
                <div className="pinned-image__container">
                  <img src="/img/heroes/spa.jpg" alt="" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
