import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { userApi } from '../../api/user.api';
import { useAuth } from '../../hooks/useAuth';
import { formatDate, fullName } from '../../utils/format';
import Badge from '../../components/common/Badge';
import Avatar from '../../components/common/Avatar';
import Spinner from '../../components/common/Spinner';
import EmptyState from '../../components/common/EmptyState';
import Pagination from '../../components/common/Pagination';

export default function Guests() {
  const { user, isAdmin } = useAuth();
  const canViewGuests = isAdmin || ['manager', 'receptionist'].includes(user?.staffRole);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['guests', { search, page }],
    queryFn: () => userApi.guestDirectory({ search: search || undefined, page, limit: 20 }),
    enabled: canViewGuests,
  });

  if (!canViewGuests) {
    return (
      <div className="ls-card">
        <EmptyState icon="bi-people" title="Access restricted" text="The guest directory is available to front desk, managers, and administrators." />
      </div>
    );
  }

  const guests = data?.users || [];

  return (
    <>
      <div className="ls-page-head">
        <div>
          <h1>Guests</h1>
          <p>Guest accounts, membership and status.</p>
        </div>
      </div>

      <div className="ls-card">
        <input
          className="ls-input"
          style={{ width: 280, marginBottom: 16 }}
          placeholder="Search name or email…"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          aria-label="Search guests"
        />
        {isLoading ? (
          <Spinner label="Loading guests…" />
        ) : isError ? (
          <EmptyState icon="bi-exclamation-circle" title="Could not load guests" />
        ) : guests.length === 0 ? (
          <EmptyState icon="bi-people" title="No guests found" />
        ) : (
          <>
            <div style={{ overflowX: 'auto' }}>
              <table className="ls-table">
                <thead>
                  <tr>
                    <th>Guest</th>
                    <th>Contact</th>
                    <th>Membership</th>
                    <th>Points</th>
                    <th>Status</th>
                    <th>Joined</th>
                  </tr>
                </thead>
                <tbody>
                  {guests.map((g) => (
                    <tr key={g._id}>
                      <td>
                        <div className="guest-cell">
                          <Avatar user={g} />
                          <div>
                            <div className="g-name">{fullName(g)}</div>
                            <div className="g-mail">{g.country || ''}</div>
                          </div>
                        </div>
                      </td>
                      <td>{g.email}{g.phone ? <div className="g-mail">{g.phone}</div> : null}</td>
                      <td style={{ textTransform: 'capitalize' }}>{g.membershipTier || 'silver'}</td>
                      <td>{(g.rewardPoints || 0).toLocaleString()}</td>
                      <td>
                        <Badge status={g.status} />
                        {!g.isEmailVerified ? <div style={{ marginTop: 4 }}><Badge status="pending" label="unverified" /></div> : null}
                      </td>
                      <td>{formatDate(g.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination pagination={data?.pagination} onPageChange={setPage} />
          </>
        )}
      </div>
    </>
  );
}
