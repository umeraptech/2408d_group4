import {
  Bar,
  BarChart as ReBarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export default function BarChart({ data = [], xKey = 'date', dataKey = 'revenue', color = '#978667', height = 240, money = true }) {
  const formatted = (data || []).map((row) => ({
    ...row,
    label: row[xKey] != null ? String(row[xKey]) : '',
  }));
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <ReBarChart data={formatted} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11 }} />
          <YAxis
            tick={{ fontSize: 11 }}
            tickFormatter={(v) => (money ? `$${Number(v).toLocaleString()}` : v)}
          />
          <Tooltip
            formatter={(value) => [money ? `$${Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 })}` : value, dataKey]}
          />
          <Bar dataKey={dataKey} fill={color} radius={[4, 4, 0, 0]} />
        </ReBarChart>
      </ResponsiveContainer>
    </div>
  );
}
