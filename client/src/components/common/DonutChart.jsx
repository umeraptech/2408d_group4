import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import Badge from './Badge';

const COLORS = {
  occupied: '#978667',
  available: '#2a9d6b',
  cleaning: '#f0ad4e',
  maintenance: '#c0392b',
  reserved: '#0d6efd',
};

export default function DonutChart({ data = {}, height = 200 }) {
  const entries = Object.entries(data)
    .filter(([, v]) => Number(v) > 0)
    .map(([name, value]) => ({ name, value: Number(value) }));
  const total = entries.reduce((s, e) => s + e.value, 0);

  if (!entries.length) {
    return <p style={{ fontSize: 13, color: '#8a8f99' }}>No rooms yet.</p>;
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 24, flexWrap: 'wrap' }}>
      <div style={{ width: 180, height }}>
        <ResponsiveContainer>
          <PieChart>
            <Pie data={entries} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="92%" paddingAngle={2}>
              {entries.map((e) => (
                <Cell key={e.name} fill={COLORS[e.name] || '#8a8f99'} />
              ))}
            </Pie>
            <Tooltip formatter={(value, name) => [`${value} room(s)`, name]} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div style={{ flex: 1, minWidth: 160, fontSize: 13 }}>
        {entries.map((e) => (
          <div key={e.name} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, textTransform: 'capitalize' }}>
            <span><Badge status={e.name} /> {e.name.replace(/_/g, ' ')}</span>
            <strong>{total ? Math.round((e.value / total) * 100) : 0}%</strong>
          </div>
        ))}
      </div>
    </div>
  );
}
