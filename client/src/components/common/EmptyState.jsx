export default function EmptyState({ icon = 'bi-inbox', title = 'Nothing here yet', text = '', action = null }) {
  return (
    <div className="ls-empty" style={{ textAlign: 'center', padding: '40px 20px', color: '#8a8f99' }}>
      <i className={`bi ${icon}`} style={{ fontSize: 36, display: 'block', marginBottom: 12 }} />
      <div style={{ fontWeight: 600, color: '#555', marginBottom: 6 }}>{title}</div>
      {text ? <p style={{ fontSize: 13, margin: '0 0 14px' }}>{text}</p> : null}
      {action}
    </div>
  );
}
