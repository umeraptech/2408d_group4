export default function KpiCard({ label, value, icon, meta, metaClassName = '' }) {
  return (
    <div className="ls-kpi">
      <div className="kpi-top">
        <span className="kpi-label">{label}</span>
        {icon ? <span className="kpi-icon"><i className={`bi ${icon}`} /></span> : null}
      </div>
      <div className="kpi-value">{value}</div>
      {meta ? <div className="kpi-meta"><span className={metaClassName}>{meta}</span></div> : null}
    </div>
  );
}
