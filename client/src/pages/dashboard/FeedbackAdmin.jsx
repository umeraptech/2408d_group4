import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { feedbackApi } from '../../api/feedback.api';
import { useSocket } from '../../hooks/useSocket';
import { formatDate, fullName } from '../../utils/format';
import Badge from '../../components/common/Badge';
import Avatar from '../../components/common/Avatar';
import KpiCard from '../../components/common/KpiCard';
import Spinner from '../../components/common/Spinner';
import EmptyState from '../../components/common/EmptyState';

function Stars({ value = 0 }) {
  return (
    <span aria-label={`${value} stars`} style={{ color: '#f0ad4e', fontSize: 13 }}>
      {'★'.repeat(value)}
      <span style={{ color: '#d8dbe0' }}>{'★'.repeat(Math.max(0, 5 - value))}</span>
    </span>
  );
}

export default function FeedbackAdmin() {
  const { subscribe } = useSocket();
  const queryClient = useQueryClient();
  const [minRating, setMinRating] = useState('');
  const [page, setPage] = useState(1);
  const [replies, setReplies] = useState({});

  useEffect(() => {
    const off = subscribe('feedback:new', () => {
      queryClient.invalidateQueries({ queryKey: ['feedback'] });
      queryClient.invalidateQueries({ queryKey: ['feedback-stats'] });
    });
    return off;
  }, [subscribe, queryClient]);

  const { data: stats } = useQuery({ queryKey: ['feedback-stats'], queryFn: () => feedbackApi.stats(), staleTime: 30_000 });

  const { data, isLoading } = useQuery({
    queryKey: ['feedback', { minRating, page }],
    queryFn: () => feedbackApi.list({ minRating: minRating || undefined, page, limit: 20 }),
    staleTime: 15_000,
  });
  const feedback = data?.feedback || data?.items || [];

  const submitReply = async (id) => {
    const reply = (replies[id] || '').trim();
    if (!reply) {
      toast.error('Write a reply first');
      return;
    }
    try {
      await feedbackApi.reply(id, reply);
      toast.success('Reply posted');
      queryClient.invalidateQueries({ queryKey: ['feedback'] });
      setReplies((r) => ({ ...r, [id]: '' }));
    } catch {
      // interceptor
    }
  };

  return (
    <>
      <div className="ls-page-head">
        <div>
          <h1>Feedback</h1>
          <p>Guest reviews, sentiment and replies.</p>
        </div>
      </div>

      {stats ? (
        <div className="ls-kpi-grid" style={{ marginBottom: 22 }}>
          <KpiCard label="Average Rating" value={`${stats.avgOverall ?? '—'} ★`} icon="bi-star-fill" />
          <KpiCard label="Reviews" value={stats.totalCount ?? feedback.length} icon="bi-chat-quote" />
          <KpiCard label="Positive" value={`${stats.positivePct ?? 0}%`} icon="bi-hand-thumbs-up" />
          <KpiCard label="Negative" value={`${stats.negativePct ?? 0}%`} icon="bi-hand-thumbs-down" />
        </div>
      ) : null}

      <div className="ls-card">
        <select className="ls-input" style={{ width: 200, marginBottom: 16 }} value={minRating} onChange={(e) => { setMinRating(e.target.value); setPage(1); }} aria-label="Filter by minimum rating">
          <option value="">All ratings</option>
          {[5, 4, 3, 2, 1].map((n) => (
            <option key={n} value={n}>{n}★ &amp; up</option>
          ))}
        </select>

        {isLoading ? (
          <Spinner label="Loading feedback…" />
        ) : feedback.length === 0 ? (
          <EmptyState icon="bi-star" title="No feedback yet" />
        ) : (
          feedback.map((item) => (
            <div key={item._id} style={{ padding: '16px 0', borderBottom: '1px solid #f0eee8' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <div className="guest-cell">
                  <Avatar user={item.guest} />
                  <div>
                    <div className="g-name">{fullName(item.guest)}</div>
                    <div className="g-mail">{formatDate(item.createdAt)}</div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <Stars value={item.ratings?.overall || 0} />
                  <Badge status={item.sentiment} />
                </div>
              </div>
              {item.comment ? <p style={{ fontSize: 14, margin: '10px 0 4px' }}>{item.comment}</p> : null}
              <div style={{ fontSize: 12, color: '#8a8f99' }}>
                Cleanliness {item.ratings?.cleanliness ?? '—'} · Staff {item.ratings?.staff ?? '—'} · Food {item.ratings?.food ?? '—'} · Value {item.ratings?.value ?? '—'} · Location {item.ratings?.location ?? '—'}
              </div>
              {item.staffReply?.text ? (
                <div style={{ background: '#faf8f5', borderRadius: 8, padding: '10px 14px', marginTop: 10, fontSize: 13 }}>
                  <strong>Management reply:</strong> {item.staffReply.text}
                </div>
              ) : (
                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                  <input
                    className="ls-input"
                    style={{ flex: 1 }}
                    placeholder="Write a reply…"
                    value={replies[item._id] || ''}
                    onChange={(e) => setReplies((r) => ({ ...r, [item._id]: e.target.value }))}
                    aria-label="Reply to feedback"
                  />
                  <button type="button" className="ls-btn outline sm" onClick={() => submitReply(item._id)}>Reply</button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </>
  );
}
