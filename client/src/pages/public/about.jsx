import { useQuery } from '@tanstack/react-query';
import { userApi } from '../../api/user.api';
import { fullName, initials } from '../../utils/format';
import Spinner from '../../components/common/Spinner';

function roleTitle(member) {
  if (member.role === 'admin') return 'Administrator';
  const map = {
    manager: 'Manager',
    receptionist: 'Front Desk Lead',
    housekeeping: 'Head of Housekeeping',
    maintenance: 'Chief Engineer',
  };
  return map[member.staffRole] || member.staffRole || 'Leadership';
}

export default function About() {
  const { data: staffData, isLoading } = useQuery({
    queryKey: ['featured-staff'],
    queryFn: () => userApi.getFeaturedStaff(),
    staleTime: 60_000,
  });
  const staff = staffData?.staff || [];

  return (
    <>
      {/* Hero */}
      <div className="hero small">
        <img src="/img/heroes/about.jpg" alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
        <div className="wrapper opacity-mask d-flex align-items-center justify-content-center" data-opacity-mask="rgba(0, 0, 0, 0.55)">
          <div className="container">
            <small className="slide-animated one">Since 1998</small>
            <h3 className="slide-animated two">The LuxuryStay Story</h3>
          </div>
        </div>
      </div>

      {/* Story section */}
      <div className="container margin_120_95">
        <div className="row justify-content-between align-items-center">
          <div className="col-lg-5">
            <small>Our Philosophy</small>
            <h2>Quiet luxury, considered detail</h2>
            <p>
              For over two decades LuxuryStay Hospitality has cultivated a singular idea: that true luxury is felt,
              not flaunted. Our properties blend architectural restraint with deep, intuitive service — every
              interaction rehearsed, every comfort anticipated.
            </p>
            <p>
              From our flagship city property to the coastal villas, each address is treated as a private home,
              where staff remember your name, your morning ritual, and the way you take your coffee.
            </p>
          </div>
          <div className="col-lg-6">
            <div className="pinned-image rounded_container pinned-image--small mb-4">
              <div className="pinned-image__container">
                <img src="/img/home_1.jpg" alt="" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* By the numbers */}
      <div className="bg_white">
        <div className="container margin_120_95">
          <div className="title mb-5">
            <small>By the numbers</small>
            <h2>A portfolio of distinction</h2>
          </div>
          <div className="ls-kpi-grid">
            <div className="ls-kpi">
              <span className="kpi-label">Properties</span>
              <div className="kpi-value">12</div>
              <div className="kpi-meta">across 8 countries</div>
            </div>
            <div className="ls-kpi">
              <span className="kpi-label">Suites &amp; Rooms</span>
              <div className="kpi-value">1,840</div>
              <div className="kpi-meta">curated individually</div>
            </div>
            <div className="ls-kpi">
              <span className="kpi-label">Staff</span>
              <div className="kpi-value">3,200+</div>
              <div className="kpi-meta">dedicated hosts</div>
            </div>
            <div className="ls-kpi">
              <span className="kpi-label">Guest Returns</span>
              <div className="kpi-value">68%</div>
              <div className="kpi-meta">in 12 months</div>
            </div>
          </div>
        </div>
      </div>

      {/* Leadership */}
      <div className="container margin_120_95">
        <div className="title mb-5">
          <small>Leadership</small>
          <h2>The people behind the stay</h2>
        </div>
        {isLoading ? (
          <Spinner label="Loading team…" />
        ) : staff.length === 0 ? (
          <p style={{ color: '#8a8f99' }}>Our leadership team profiles are being updated.</p>
        ) : (
          <div className="row g-4">
            {staff.map((member) => {
              const name = fullName(member);
              const avatarUrl = member.avatar?.url;
              return (
                <div className="col-lg-3 col-md-6" key={member._id}>
                  <div className="ls-card" style={{ textAlign: 'center', height: '100%' }}>
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        className="rounded-circle"
                        width="80"
                        height="80"
                        style={{ objectFit: 'cover', marginBottom: 10 }}
                        alt={name}
                      />
                    ) : (
                      <div
                        className="rounded-circle"
                        style={{
                          width: 80,
                          height: 80,
                          margin: '0 auto 10px',
                          background: 'var(--ls-gold)',
                          color: '#fff',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 24,
                          fontWeight: 700,
                        }}
                      >
                        {initials(name)}
                      </div>
                    )}
                    <h3 style={{ fontSize: 16 }}>{name}</h3>
                    <p style={{ fontSize: 12, color: 'var(--ls-gold)', margin: 0 }}>{roleTitle(member)}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
