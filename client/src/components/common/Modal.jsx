import { useEffect, useId, useRef } from 'react';

export default function Modal({ open, title, onClose, children, footer = null, size = '' }) {
  const titleId = useId();
  const closeRef = useRef(null);
  const restoreFocusRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    restoreFocusRef.current = document.activeElement;
    closeRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (restoreFocusRef.current && typeof restoreFocusRef.current.focus === 'function') {
        restoreFocusRef.current.focus();
      }
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? titleId : undefined}
      aria-label={title ? undefined : 'Dialog'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      style={{
        position: 'fixed', inset: 0, background: 'rgba(20,22,26,.45)', zIndex: 2000,
        display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 16px', overflowY: 'auto',
      }}
    >
      <div className="ls-card" style={{ width: '100%', maxWidth: size === 'lg' ? 820 : 560, background: '#fff' }}>
        <div className="ls-card-head">
          <h3 id={titleId}>{title}</h3>
          <button ref={closeRef} type="button" className="ls-btn ghost sm" onClick={onClose} aria-label="Close dialog">
            <i className="bi bi-x-lg" aria-hidden="true" />
          </button>
        </div>
        <div>{children}</div>
        {footer ? <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 18 }}>{footer}</div> : null}
      </div>
    </div>
  );
}
