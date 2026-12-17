import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { reportApi } from '../../api/report.api';
import { useAuth } from '../../hooks/useAuth';
import { formatMoney } from '../../utils/format';
import BarChart from '../../components/common/BarChart';
import LineChart from '../../components/common/LineChart';
import Spinner from '../../components/common/Spinner';
import EmptyState from '../../components/common/EmptyState';

const PIE_COLORS = ['#978667', '#2a9d6b', '#0d6efd', '#f0ad4e', '#c0392b', '#6a6f78', '#7a6a4a'];

function ReportCard({ title, children, loading }) {
  return (
    <div className="ls-card">
      <div className="ls-card-head">
        <h3>{title}</h3>
      </div>
      {loading ? <Spinner label="Loading…" /> : children}
    </div>
  );
}

export default function Reports() {
  const { isAdmin } = useAuth();
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);

  const monthly = useQuery({ queryKey: ['report-monthly', year], queryFn: () => reportApi.revenueMonthly(year), enabled: isAdmin });
  const byType = useQuery({ queryKey: ['report-by-type', year], queryFn: () => reportApi.revenueByRoomType(year), enabled: isAdmin });
  const bySource = useQuery({ queryKey: ['report-by-source'], queryFn: () => reportApi.bookingsBySource(), enabled: isAdmin });
  const demographics = useQuery({ queryKey: ['report-demographics'], queryFn: () => reportApi.guestDemographics(), enabled: isAdmin });
  const trend = useQuery({ queryKey: ['report-trend'], queryFn: () => reportApi.occupancyTrend(30), enabled: isAdmin });

  const monthlyData = useMemo(
    () =>
      (monthly.data?.monthlyRevenue || []).map((row) => ({
        ...row,
        label: new Date(2000, row.month - 1, 1).toLocaleDateString(undefined, { month: 'short' }),
      })),
    [monthly.data]
  );

  const typeData = byType.data?.revenueByRoomType || [];
  const sourceData = bySource.data?.bookingsBySource || [];

  if (!isAdmin) {
    return (
      <div className="ls-card">
        <EmptyState icon="bi-bar-chart-line" title="Administrator access required" text="Reports are available to administrators. The main dashboard still shows today's KPIs." />
      </div>
    );
  }

  return (
    <>
      <div className="ls-page-head">
        <div>
          <h1>Reports</h1>
          <p>Revenue, bookings, guests and occupancy — computed live from the database.</p>
        </div>
        <div className="actions">
          <select className="ls-input" style={{ width: 140 }} value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Report year">
            {[0, 1, 2].map((offset) => (
              <option key={offset} value={currentYear - offset}>{currentYear - offset}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="row g-4">
        <div className="col-lg-8">
          <ReportCard title={`Monthly revenue — ${year}`} loading={monthly.isLoading}>
            <BarChart data={monthlyData} xKey="label" dataKey="revenue" height={260} />
          </ReportCard>
        </div>
        <div className="col-lg-4">
          <ReportCard title="Revenue by room type" loading={byType.isLoading}>
            {typeData.length === 0 ? (
              <EmptyState icon="bi-pie-chart" title="No paid invoices this year" />
            ) : (
              <>
                <div style={{ width: '100%', height: 220 }}>
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie data={typeData} dataKey="revenue" nameKey="roomType" innerRadius="55%" outerRadius="90%" paddingAngle={2}>
                        {typeData.map((row, idx) => (
                          <Cell key={row.roomType} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value, name) => [formatMoney(value), name]} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                {typeData.map((row, idx) => (
                  <div key={row.roomType} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                    <span>
                      <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 3, background: PIE_COLORS[idx % PIE_COLORS.length], marginRight: 8 }} />
                      {row.roomType}
                    </span>
                    <strong>{row.percentage}% · {formatMoney(row.revenue)}</strong>
                  </div>
                ))}
              </>
            )}
          </ReportCard>
        </div>
      </div>

      <div className="row g-4" style={{ marginTop: 4 }}>
        <div className="col-lg-4">
          <ReportCard title="Bookings by source" loading={bySource.isLoading}>
            {sourceData.length === 0 ? (
              <EmptyState icon="bi-broadcast" title="No bookings yet" />
            ) : (
              <>
                <BarChart data={sourceData} xKey="source" dataKey="count" money={false} height={220} />
                {sourceData.map((row) => (
                  <div key={row.source} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                    <span>{row.source}</span>
                    <strong>{row.count} ({row.percentage}%)</strong>
                  </div>
                ))}
              </>
            )}
          </ReportCard>
        </div>
        <div className="col-lg-4">
          <ReportCard title="Guest demographics" loading={demographics.isLoading}>
            {(demographics.data?.demographics || []).length === 0 ? (
              <EmptyState icon="bi-globe" title="No guests yet" />
            ) : (
              (demographics.data?.demographics || []).map((row) => (
                <div key={row.region} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 8 }}>
                  <span>{row.region}</span>
                  <strong>
                    {row.count} ({row.percentage}%)
                  </strong>
                </div>
              ))
            )}
          </ReportCard>
        </div>
        <div className="col-lg-4">
          <ReportCard title="Occupancy trend — 30 days" loading={trend.isLoading}>
            <LineChart data={trend.data?.occupancyTrend || []} xKey="date" dataKey="occupancyRate" height={220} />
          </ReportCard>
        </div>
      </div>
    </>
  );
}
