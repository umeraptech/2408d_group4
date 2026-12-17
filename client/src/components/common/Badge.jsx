const VARIANT_MAP = {
  // reservations / generic success
  confirmed: 'success',
  checked_in: 'info',
  checked_out: 'muted',
  pending: 'warning',
  cancelled: 'danger',
  no_show: 'danger',
  // invoices
  paid: 'success',
  issued: 'info',
  partial: 'warning',
  overdue: 'danger',
  draft: 'muted',
  // rooms
  available: 'success',
  occupied: 'info',
  cleaning: 'warning',
  maintenance: 'danger',
  reserved: 'gold',
  // housekeeping
  assigned: 'info',
  in_progress: 'warning',
  completed: 'success',
  skipped: 'muted',
  // maintenance
  open: 'warning',
  resolved: 'success',
  unresolved: 'danger',
  // priorities
  urgent: 'danger',
  high: 'warning',
  medium: 'info',
  low: 'muted',
  // users
  active: 'success',
  inactive: 'muted',
  suspended: 'danger',
  // feedback sentiment
  positive: 'success',
  neutral: 'warning',
  negative: 'danger',
};

export function badgeVariant(status) {
  return VARIANT_MAP[String(status || '').toLowerCase()] || 'muted';
}

export default function Badge({ status, label, variant }) {
  const text = label || String(status || '—').replace(/_/g, ' ');
  return <span className={`ls-badge ${variant || badgeVariant(status)}`}>{text}</span>;
}
