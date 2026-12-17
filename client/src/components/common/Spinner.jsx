export default function Spinner({ fullPage = false, label = 'Loading…' }) {
  if (fullPage) {
    return (
      <div style={{ minHeight: '60vh', display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center', justifyContent: 'center' }}>
        <div className="spinner-border text-secondary" role="status" aria-label={label} />
        <span style={{ fontSize: 13, color: '#8a8f99' }}>{label}</span>
      </div>
    );
  }
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '24px 0' }}>
      <div className="spinner-border spinner-border-sm text-secondary" role="status" aria-label={label} />
      <span style={{ fontSize: 13, color: '#8a8f99' }}>{label}</span>
    </div>
  );
}
