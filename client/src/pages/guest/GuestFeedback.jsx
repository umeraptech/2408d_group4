import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { reservationApi } from '../../api/reservation.api';
import { feedbackApi } from '../../api/feedback.api';
import { formatDate } from '../../utils/format';
import Spinner from '../../components/common/Spinner';
import EmptyState from '../../components/common/EmptyState';

const RATING_FIELDS = [
  ['overall', 'Overall'],
  ['cleanliness', 'Cleanliness'],
  ['staff', 'Staff'],
  ['food', 'Food'],
  ['value', 'Value'],
  ['location', 'Location'],
];

function StarPicker({ label, value, onChange }) {
  return (
    <div className="form-group">
      <label>{label}</label>
      <div style={{ display: 'flex', gap: 4 }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-label={`${label} ${n} star${n === 1 ? '' : 's'}`}
            onClick={() => onChange(n)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 22, lineHeight: 1, color: n <= value ? '#f0ad4e' : '#d8dbe0', padding: 2 }}
          >
            ★
          </button>
        ))}
      </div>
    </div>
  );
}

export default function GuestFeedback() {
  const queryClient = useQueryClient();
  const [reservationId, setReservationId] = useState('');
  const [ratings, setRatings] = useState({ overall: 5, cleanliness: 5, staff: 5, food: 5, value: 5, location: 5 });
  const [comment, setComment] = useState('');
  const [wouldRecommend, setWouldRecommend] = useState(true);
  const [saving, setSaving] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['my-reservations-feedback'],
    queryFn: () => reservationApi.mine({ status: 'checked_out', limit: 50 }),
    staleTime: 30_000,
  });

  const { data: myFeedbackData, isLoading: loadingMine } = useQuery({
    queryKey: ['feedback-mine'],
    queryFn: () => feedbackApi.mine(),
    staleTime: 30_000,
  });

  const completed = data?.reservations || [];
  const reviewedIds = useMemo(() => {
    const list = myFeedbackData?.feedback || [];
    return new Set(list.map((f) => String(f.reservation?._id || f.reservation)));
  }, [myFeedbackData]);

  const unreviewed = useMemo(
    () => completed.filter((r) => !reviewedIds.has(String(r._id))),
    [completed, reviewedIds]
  );

  useEffect(() => {
    if (!unreviewed.length) {
      setReservationId('');
    } else if (!unreviewed.some((r) => String(r._id) === String(reservationId))) {
      setReservationId(String(unreviewed[0]._id));
    }
  }, [unreviewed, reservationId]);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await feedbackApi.create({ reservationId, ratings, comment: comment || undefined, wouldRecommend });
      toast.success('Thank you for your feedback!');
      setComment('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['feedback-mine'] }),
        queryClient.invalidateQueries({ queryKey: ['my-reservations-feedback'] }),
        queryClient.invalidateQueries({ queryKey: ['feedback-mine-count'] }),
      ]);
    } catch {
      // interceptor (409 duplicate, 400 not eligible)
    } finally {
      setSaving(false);
    }
  };

  if (isLoading || loadingMine) return <Spinner label="Loading your past stays…" />;

  return (
    <>
      <div className="ls-page-head">
        <div>
          <h1>Leave Feedback</h1>
          <p>Tell us how your stay was — it shapes every future guest&apos;s experience.</p>
        </div>
      </div>

      {completed.length === 0 ? (
        <div className="ls-card">
          <EmptyState icon="bi-star" title="No completed stays yet" text="Feedback unlocks after check-out. We hope to hear from you soon!" />
        </div>
      ) : unreviewed.length === 0 ? (
        <div className="ls-card">
          <EmptyState icon="bi-check-circle" title="All completed stays reviewed" text="Thank you! You have already submitted feedback for all of your completed reservations." />
        </div>
      ) : (
        <div className="ls-card" style={{ maxWidth: 720 }}>
          <form onSubmit={submit}>
            <div className="form-group">
              <label htmlFor="stay">Stay</label>
              <select id="stay" className="form-control" value={reservationId} onChange={(e) => setReservationId(e.target.value)} required>
                {unreviewed.map((r) => (
                  <option key={r._id} value={r._id}>
                    {r.bookingId} · {r.roomType?.name || 'Room'} · {formatDate(r.checkOut)}
                  </option>
                ))}
              </select>
            </div>
            <div className="row g-3">
              {RATING_FIELDS.map(([key, label]) => (
                <div className="col-md-4" key={key}>
                  <StarPicker label={label} value={ratings[key]} onChange={(n) => setRatings((r) => ({ ...r, [key]: n }))} />
                </div>
              ))}
            </div>
            <div className="form-group">
              <label htmlFor="comment">Comments</label>
              <textarea id="comment" className="form-control" rows={4} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="What stood out? What could we improve?" />
            </div>
            <label style={{ fontSize: 13, display: 'block', marginBottom: 16 }}>
              <input type="checkbox" checked={wouldRecommend} onChange={(e) => setWouldRecommend(e.target.checked)} style={{ marginRight: 8 }} />
              I would recommend LuxuryStay
            </label>
            <button type="submit" className="ls-btn gold" disabled={saving || !reservationId}>
              {saving ? 'Sending…' : 'Submit feedback'}
            </button>
          </form>
        </div>
      )}
    </>
  );
}
