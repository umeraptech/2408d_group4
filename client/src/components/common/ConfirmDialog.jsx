import Modal from './Modal';

export default function ConfirmDialog({ open, title = 'Are you sure?', message = '', confirmLabel = 'Confirm', danger = false, onConfirm, onCancel, busy = false }) {
  return (
    <Modal
      open={open}
      title={title}
      onClose={onCancel}
      footer={
        <>
          <button type="button" className="ls-btn outline" onClick={onCancel} disabled={busy}>Cancel</button>
          <button
            type="button"
            className={`ls-btn ${danger ? 'danger' : 'gold'}`}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? 'Working…' : confirmLabel}
          </button>
        </>
      }
    >
      <p style={{ fontSize: 14, color: '#555', margin: 0 }}>{message}</p>
    </Modal>
  );
}
