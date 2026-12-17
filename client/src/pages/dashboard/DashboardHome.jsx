import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { reportApi } from '../../api/report.api';
import { useAuth } from '../../hooks/useAuth';
import { useSocket } from '../../hooks/useSocket';
import { useEffect } from 'react';
import { formatMoney, fullName, initials } from '../../utils/format';
import KpiCard from '../../components/common/KpiCard';
import BarChart from '../../components/common/BarChart';
import DonutChart from '../../components/common/DonutChart';
import Spinner from '../../components/common/Spinner';
import Avatar from '../../components/common/Avatar';
import Badge from '../../components/common/Badge';
import { formatTime } from '../../utils/format';

const ACTIVITY_ICONS = {
  check_in: 'bi-box-arrow-in-right',
  check_out: 'bi-box-arrow-right',
  housekeeping: 'bi-brush',
  maintenance: 'bi-tools',
};

export default function DashboardHome() {
  const { user } = useAuth();
  const { subscribe } = useSocket();
  const queryClient = useQueryClient();
  const isManagerOrAdmin = user?.role === 'admin' || user?.staffRole === 'manager';

  const { data, isLoading, isError } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => reportApi.dashboard(),
    enabled: isManagerOrAdmin,
    staleTime: 30_000,
  });

  useEffect(() => {
    const offUpdate = subscribe('dashboard:update', () => {
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    });
    const offRoom = subscribe('room:statusChanged', () => {
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    });
    return () => {
      offUpdate?.();
      offRoom?.();
    };
  }, [subscribe, queryClient]);

  const todayLabel = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

  if (!isManagerOrAdmin) {
    return (
      <div className="ls-card">
        <h1>Welcome, {user?.firstName || 'Team Member'}</h1>
        <p style={{ color: '#8a8f99', margin: 0 }}>
          Use the navigation menu to manage your assigned tasks and daily operations.
        </p>
      </div>
    );
  }

  if (isLoading) return <Spinner label="Loading dashboard…" />;
  if (isError || !data) {
    return (
      <div className="ls-card">
        <p>Dashboard data could not be loaded. Please refresh in a moment.</p>
      </div>
    );
  }

  const { kpis, revenueLast7Days, roomStatus, todaysActivity, arrivalsDeparturesToday } = data;

  return (
    <>
      <div className="ls-page-head">
        <div>
          <h1>Welcome back, {user?.firstName || 'there'}</h1>
          <p>Here&apos;s what&apos;s happening at LuxuryStay today, {todayLabel}.</p>
        </div>
        <div className="actions">
          {user?.role === 'admin' ? (
            <Link to="/dashboard/reports" className="ls-btn outline">
              <i className="bi bi-download" /> Export
            </Link>
          ) : null}
          <Link to="/dashboard/reservations" className="ls-btn gold">
            <i className="bi bi-plus-lg" /> New Reservation
          </Link>
        </div>
      </div>

      <div className="ls-kpi-grid">
        <KpiCard label="Today's Revenue" value={formatMoney(kpis.todaysRevenue)} icon="bi-cash-stack" />
        <KpiCard label="Occupancy" value={`${kpis.occupancy}%`} icon="bi-door-open" />
        <KpiCard label="Check-ins Today" value={kpis.checkInsToday} icon="bi-box-arrow-in-right" />
        <KpiCard label="Check-outs Today" value={kpis.checkOutsToday} icon="bi-box-arrow-right" />
      </div>

      <div className="row g-4" style={{ marginTop: 22 }}>
        <div className="col-lg-8">
          <div className="ls-card">
            <div className="ls-card-head">
              <h3>Revenue &amp; Occupancy - Last 7 days</h3>
              {user?.role === 'admin' ? (
                <div className="tools">
                  <Link to="/dashboard/reports">View report</Link>
                </div>
              ) : null}
            </div>
            <BarChart data={revenueLast7Days} xKey="date" dataKey="revenue" height={220} />
          </div>
        </div>
        <div className="col-lg-4">
          <div className="ls-card">
            <div className="ls-card-head">
              <h3>Today&apos;s activity</h3>
            </div>
            {todaysActivity.length === 0 ? (
              <p style={{ fontSize: 13, color: '#8a8f99' }}>No activity recorded today yet.</p>
            ) : (
              <ul className="ls-timeline">
                {todaysActivity.slice(0, 8).map((event, idx) => (
                  <li key={`${event.type}-${event.refId || idx}`}>
                    <div className="t-time">{formatTime(event.time)}</div>
                    <div className="t-title">
                      <i className={`bi ${ACTIVITY_ICONS[event.type] || 'bi-dot'}`} /> {event.detail}
                    </div>
                    <div className="t-text">
                      {event.guestName ? `${event.guestName} · ` : ''}
                      {event.roomNumber ? `Room ${event.roomNumber}` : ''}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      <div className="row g-4" style={{ marginTop: 22 }}>
        <div className="col-lg-5">
          <div className="ls-card">
            <div className="ls-card-head">
              <h3>Room status</h3>
            </div>
            <DonutChart data={roomStatus} />
          </div>
        </div>
        <div className="col-lg-7">
          <div className="ls-card">
            <div className="ls-card-head">
              <h3>Arrivals &amp; departures today</h3>
              <div className="tools">
                <Link to="/dashboard/reservations">All reservations</Link>
              </div>
            </div>
            {arrivalsDeparturesToday.length === 0 ? (
              <p style={{ fontSize: 13, color: '#8a8f99' }}>No arrivals or departures scheduled today.</p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table className="ls-table">
                  <thead>
                    <tr>
                      <th>Guest</th>
                      <th>Room</th>
                      <th>Type</th>
                      <th>Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {arrivalsDeparturesToday.map((item, idx) => (
                      <tr key={`${item.bookingId}-${item.type}-${idx}`}>
                        <td>
                          <div className="guest-cell">
                            <Avatar name={item.guestName} />
                            <div>
                              <div className="g-name">{item.guestName}</div>
                              <div className="g-mail">{item.bookingId || ''}</div>
                            </div>
                          </div>
                        </td>
                        <td>{item.roomNumber || '—'}</td>
                        <td>
                          <Badge
                            status={item.type === 'arrival' ? 'checked_in' : 'checked_out'}
                            label={item.type === 'arrival' ? 'Arrival' : 'Departure'}
                          />
                        </td>
                        <td>{formatTime(item.time)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

export { fullName, initials };
