export default function Pagination({ pagination, onPageChange }) {
  if (!pagination || (pagination.pages || 1) <= 1) return null;
  const { page, pages } = pagination;
  return (
    <nav aria-label="Pagination" style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', alignItems: 'center', marginTop: 16 }}>
      <button
        type="button"
        className="ls-btn outline sm"
        disabled={page <= 1}
        aria-label="Previous page"
        onClick={() => onPageChange(page - 1)}
      >
        Prev
      </button>
      <span style={{ fontSize: 13, color: '#555' }} aria-current="page">Page {page} of {pages}</span>
      <button
        type="button"
        className="ls-btn outline sm"
        disabled={page >= pages}
        aria-label="Next page"
        onClick={() => onPageChange(page + 1)}
      >
        Next
      </button>
    </nav>
  );
}
