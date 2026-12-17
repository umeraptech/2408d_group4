export default function FilterBar({ children }) {
  return (
    <div className="ls-filter" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 16 }}>
      {children}
    </div>
  );
}
