import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { serviceRequestApi } from '../../api/serviceRequest.api';
import { userApi } from '../../api/user.api';
import { useAuth } from '../../hooks/useAuth';
import { useSocket } from '../../hooks/useSocket';
import { formatDateTime, fullName } from '../../utils/format';
import Badge from '../../components/common/Badge';
import Spinner from '../../components/common/Spinner';
import EmptyState from '../../components/common/EmptyState';

const SERVICE_TYPES = ['room_service', 'wake_up_call', 'transportation', 'spa_booking', 'late_checkout', 'extra_pillows', 'other'];
const STATUSES = ['requested', 'confirmed', 'in_progress', 'completed', 'cancelled'];

// Which staff sub-role normally handles each service type (auto-assign mapping).
const SERVICE_TO_ROLE = {
  room_service: 'housekeeping',
  wake_up_call: 'housekeeping',
  late_checkout: 'receptionist',
  extra_pillows: 'housekeeping',
  transportation: 'receptionist',
  spa_booking: 'receptionist',
  other: 'manager',
};

export default function ServiceRequests() {
  const { user, isAdmin } = useAuth();
  const { subscribe } = useSocket();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState('');
  const [serviceType, setServiceType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState(null);

  const canAssign = isAdmin || user?.staffRole === 'manager';
  const canUpdateStatus = isAdmin || user?.role === 'staff';

  useEffect(() => {
    const onNew = () => {
      queryClient.invalidateQueries({ queryKey: ['service-requests'] });
      toast('New service request received');
    };
    const onUpdated = () => queryClient.invalidateQueries({ queryKey: ['service-requests'] });
    const offs = [subscribe('serviceRequest:new', onNew), subscribe('serviceRequest:updated', onUpdated)];
    return () => offs.forEach((off) => off?.());
  }, [subscribe, queryClient]);

  const { data, isLoading } = useQuery({
    queryKey: ['service-requests', { status, serviceType, from, to, page }],
    queryFn: () =>
      serviceRequestApi.list({
        status: status || undefined,
        serviceType: serviceType || undefined,
        from: from || undefined,
        to: to || undefined,
        page,
        limit: 20,
      }),
    staleTime: 10_000,
  });
  const requests = data?.serviceRequests || [];
  const pagination = data?.pagination || { page: 1, pages: 1 };

  const { data: staffData } = useQuery({
    queryKey: ['service-requests-staff'],
    queryFn: () => userApi.staffDirectory(),
    enabled: canAssign,
    staleTime: 60_000,
  });
  const staff = staffData?.users || [];

  const run = async (fn, msg, id) => {
    setBusyId(id);
    try {
      await fn();
      toast.success(msg);
      queryClient.invalidateQueries({ queryKey: ['service-requests'] });
    } catch {
      // interceptor toast
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <div className="ls-page-head">
        <div>
          <h1>Service Requests</h1>
          <p>Guest in-stay requests — assigned and tracked in real time.</p>
        </div>
      </div>

      <div className="ls-card">
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
          <select className="ls-input" style={{ width: 190 }} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Filter by status">
            <option value="">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
            ))}
          </select>
          <select className="ls-input" style={{ width: 200 }} value={serviceType} onChange={(e) => { setServiceType(e.target.value); setPage(1); }} aria-label="Filter by service type">
            <option value="">All service types</option>
            {SERVICE_TYPES.map((t) => (
              <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>
            ))}
          </select>
          <input type="date" className="ls-input" style={{ width: 170 }} value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} aria-label="Requested from" />
          <input type="date" className="ls-input" style={{ width: 170 }} value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} aria-label="Requested to" />
        </div>

        {isLoading ? (
          <Spinner label="Loading service requests…" />
        ) : requests.length === 0 ? (
          <EmptyState icon="bi-bell" title="No service requests" text="Guest requests appear here the moment they are submitted." />
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="ls-table">
              <thead>
                <tr>
                  <th>Guest</th>
                  <th>Room</th>
                  <th>Service</th>
                  <th>Details</th>
                  <th>Requested for</th>
                  <th>Status</th>
                  <th>Assigned to</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((r) => {
                  const targetRole = SERVICE_TO_ROLE[r.serviceType] || 'manager';
                  const candidates = staff.filter((s) => s.staffRole === targetRole);
                  return (
                    <tr key={r._id}>
                      <td><div className="g-name">{fullName(r.guest)}</div></td>
                      <td>{r.room?.roomNumber || '—'}</td>
                      <td>{String(r.serviceType).replace(/_/g, ' ')}</td>
                      <td>{r.details || '—'}</td>
                      <td>{formatDateTime(r.requestedFor)}</td>
                      <td><Badge status={r.status} /></td>
                      <td>
                        {r.assignedTo ? fullName(r.assignedTo) : <span style={{ color: '#8a8f99' }}>Unassigned</span>}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {canAssign ? (
                            <select
                              className="ls-input"
                              style={{ width: 180 }}
                              value=""
                              disabled={busyId === r._id || candidates.length === 0}
                              aria-label={`Assign ${targetRole} to request`}
                              onChange={(e) => {
                                if (e.target.value) run(() => serviceRequestApi.assign(r._id, e.target.value), 'Request assigned', r._id);
                              }}
                            >
                              <option value="">{r.assignedTo ? 'Reassign…' : `Assign (${targetRole})…`}</option>
                              {candidates.map((s) => (
                                <option key={s._id} value={s._id}>{fullName(s)}{s.isOnDuty ? ' • on duty' : ''}</option>
                              ))}
                            </select>
                          ) : null}
                          {canUpdateStatus ? (
                            <select
                              className="ls-input"
                              style={{ width: 160 }}
                              value={r.status}
                              disabled={busyId === r._id}
                              aria-label="Update status"
                              onChange={(e) => run(() => serviceRequestApi.updateStatus(r._id, e.target.value), 'Status updated', r._id)}
                            >
                              {STATUSES.map((s) => (
                                <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
                              ))}
                            </select>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {pagination.pages > 1 ? (
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
            <button type="button" className="ls-btn outline sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Previous</button>
            <span style={{ fontSize: 13, alignSelf: 'center' }}>Page {pagination.page} of {pagination.pages}</span>
            <button type="button" className="ls-btn outline sm" disabled={page >= pagination.pages} onClick={() => setPage((p) => p + 1)}>Next</button>
          </div>
        ) : null}
      </div>
    </>
  );
}
