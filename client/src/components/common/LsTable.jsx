export default function LsTable({ columns = [], children }) {
  return (
    <div style={{ overflowX: 'auto' }}>
      <table className="ls-table">
        {columns.length ? (
          <thead>
            <tr>
              {columns.map((col) => (
                <th key={col.key || col.label}>{col.label}</th>
              ))}
            </tr>
          </thead>
        ) : null}
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
