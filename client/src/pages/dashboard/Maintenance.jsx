import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { maintenanceApi } from '../../api/maintenance.api';
import { roomApi } from '../../api/room.api';
import { userApi } from '../../api/user.api';
import { useAuth } from '../../hooks/useAuth';
import { useSocket } from '../../hooks/useSocket';
import { MAINTENANCE_STATUSES, PRIORITIES } from '../../utils/constants';
import { formatDateTime, fullName } from '../../utils/format';
import Badge from '../../components/common/Badge';
import KpiCard from '../../components/common/KpiCard';
import Spinner from '../../components/common/Spinner';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';

const CATEGORIES = ['electrical', 'plumbing', 'hvac', 'furniture', 'other'];
const AREAS = ['room', 'lobby', 'restaurant', 'spa', 'pool', 'elevator', 'other'];

export default function Maintenance() {
  const { user, isAdmin } = useAuth();
  const { subscribe } = useSocket();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [resolveTarget, setResolveTarget] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [showReassignId, setShowReassignId] = useState(null);

  const canManage = isAdmin || user?.staffRole === 'manager';
  const isTech = user?.staffRole === 'maintenance' || isAdmin;

  useEffect(() => {
    const handler = () => queryClient.invalidateQueries({ queryKey: ['maintenance-requests'] });
    const offs = ['maintenance:requestCreated', 'maintenance:requestResolved'].map((e) => subscribe(e, handler));
    return () => offs.forEach((off) => off?.());
  }, [subscribe, queryClient]);

  const { data: stats } = useQuery({
    queryKey: ['maintenance-stats'],
    queryFn: () => maintenanceApi.stats(),
    enabled: isAdmin,
    staleTime: 30_000,
  });

  const { data, isLoading } = useQuery({
    queryKey: ['maintenance-requests', { status, priority, category, page }],
    queryFn: () => maintenanceApi.list({ status: status || undefined, priority: priority || undefined, category: category || undefined, page, limit: 20 }),
    staleTime: 10_000,
  });
  const requests = data?.requests || [];

  const { data: staffData } = useQuery({
    queryKey: ['staff-maintenance-select'],
    queryFn: () => userApi.staffDirectory({ staffRole: 'maintenance' }),
    enabled: canManage,
  });
  const technicians = staffData?.users || [];

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['maintenance-requests'] });
    queryClient.invalidateQueries({ queryKey: ['maintenance-stats'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const run = async (fn, msg, id) => {
    setBusyId(id);
    try {
      await fn();
      toast.success(msg);
      invalidate();
    } catch {
      // interceptor
    } finally {
      setBusyId(null);
    }
  };

  const handleAssign = (requestId, userId) => {
    if (!userId) return;
    run(() => maintenanceApi.assign(requestId, userId), 'Request assigned to technician', requestId);
    setShowReassignId(null);
  };

  return (
    <>
      <div className="ls-page-head">
        <div>
          <h1>Maintenance</h1>
          <p>Requests, assignments and resolutions.</p>
        </div>
        <div className="actions">
          <button type="button" className="ls-btn gold" onClick={() => setCreateOpen(true)}>
            <i className="bi bi-plus-lg" /> New request
          </button>
        </div>
      </div>

      {stats ? (
        <div className="ls-kpi-grid" style={{ marginBottom: 22 }}>
          <KpiCard label="Open" value={stats.open} icon="bi-tools" />
          <KpiCard label="In Progress" value={stats.inProgress} icon="bi-arrow-repeat" />
          <KpiCard label="Resolved MTD" value={stats.resolvedMTD} icon="bi-check2-all" />
          <KpiCard label="Avg Resolution (hrs)" value={stats.avgResolutionHours} icon="bi-stopwatch" />
        </div>
      ) : null}

      <div className="ls-card">
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
          <select className="ls-input" style={{ width: 180 }} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Filter by status">
            <option value="">All statuses</option>
            {MAINTENANCE_STATUSES.map((s) => (
              <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
            ))}
          </select>
          <select className="ls-input" style={{ width: 170 }} value={priority} onChange={(e) => { setPriority(e.target.value); setPage(1); }} aria-label="Filter by priority">
            <option value="">All priorities</option>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
          <select className="ls-input" style={{ width: 180 }} value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }} aria-label="Filter by category">
            <option value="">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        {isLoading ? (
          <Spinner label="Loading maintenance requests…" />
        ) : requests.length === 0 ? (
          <EmptyState icon="bi-tools" title="No maintenance requests" />
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="ls-table">
              <thead>
                <tr>
                  <th>Request</th>
                  <th>Room / Area</th>
                  <th>Category</th>
                  <th>Priority</th>
                  <th>Reported by</th>
                  <th>Assigned to</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((request) => {
                  const mine = String(request.assignedTo?._id || request.assignedTo || '') === String(user?._id);
                  return (
                    <tr key={request._id}>
                      <td>
                        <div className="g-name">{request.requestNumber}</div>
                        <div className="g-mail">{request.issue}</div>
                        <div className="g-mail">{formatDateTime(request.reportedAt)}</div>
                      </td>
                      <td>
                        {request.room?.roomNumber || '—'}
                        <div className="g-mail">{request.area}</div>
                      </td>
                      <td>{request.category}</td>
                      <td><Badge status={request.priority} /></td>
                      <td>{request.reportedBy ? fullName(request.reportedBy) : '—'}</td>
                      <td>
                        {request.assignedTo ? (
                          <div>
                            <div style={{ fontWeight: 600 }}>{fullName(request.assignedTo)}</div>
                            {canManage ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setShowReassignId(showReassignId === request._id ? null : request._id)}
                                  className="ls-btn ghost sm"
                                  style={{ marginTop: 4 }}
                                >
                                  Reassign
                                </button>
                                {showReassignId === request._id && (
                                  <select
                                    aria-label="Reassign technician"
                                    onChange={(e) => handleAssign(request._id, e.target.value)}
                                    className="ls-input"
                                    style={{ marginTop: 4, width: '100%' }}
                                    defaultValue=""
                                    disabled={busyId === request._id}
                                  >
                                    <option value="">Select technician…</option>
                                    {technicians.map((tech) => (
                                      <option key={tech._id} value={tech._id}>
                                        {fullName(tech)}
                                      </option>
                                    ))}
                                  </select>
                                )}
                              </>
                            ) : null}
                          </div>
                        ) : canManage ? (
                          <select
                            aria-label="Assign technician"
                            onChange={(e) => handleAssign(request._id, e.target.value)}
                            className="ls-input"
                            defaultValue=""
                            disabled={busyId === request._id}
                          >
                            <option value="" disabled>Select technician…</option>
                            {technicians.map((tech) => (
                              <option key={tech._id} value={tech._id}>
                                {fullName(tech)}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span style={{ color: '#8a8f99' }}>Unassigned</span>
                        )}
                      </td>
                      <td><Badge status={request.status} /></td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                          {canManage && request.status !== 'resolved' && technicians.length ? (
                            <select
                              className="ls-input"
                              style={{ width: 160 }}
                              value=""
                              disabled={busyId === request._id}
                              aria-label="Assign technician"
                              onChange={(e) => {
                                if (e.target.value) run(() => maintenanceApi.assign(request._id, e.target.value), 'Assigned', request._id);
                              }}
                            >
                              <option value="">Assign…</option>
                              {technicians.map((t) => (
                                <option key={t._id} value={t._id}>{fullName(t)}</option>
                              ))}
                            </select>
                          ) : null}
                          {isTech && (mine || !request.assignedTo) && ['open', 'unresolved'].includes(request.status) ? (
                            <button type="button" className="ls-btn outline sm" disabled={busyId === request._id} onClick={() => run(() => maintenanceApi.start(request._id), 'Started', request._id)}>
                              Start
                            </button>
                          ) : null}
                          {isTech && request.status !== 'resolved' ? (
                            <button type="button" className="ls-btn gold sm" disabled={busyId === request._id} onClick={() => setResolveTarget(request)}>
                              Resolve
                            </button>
                          ) : null}
                          {request.resolutionTimeMinutes != null ? (
                            <span style={{ fontSize: 12, color: '#8a8f99' }}>{request.resolutionTimeMinutes} min</span>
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
      </div>

      <CreateRequestModal open={createOpen} onClose={() => setCreateOpen(false)} onDone={invalidate} />
      <ResolveModal request={resolveTarget} onClose={() => setResolveTarget(null)} onDone={() => { invalidate(); setResolveTarget(null); }} />
    </>
  );
}

function CreateRequestModal({ open, onClose, onDone }) {
  const [form, setForm] = useState({ room: '', issue: '', category: 'other', area: 'room', priority: 'medium' });
  const [saving, setSaving] = useState(false);
  const { data: roomsData } = useQuery({ queryKey: ['rooms-inventory-select'], queryFn: () => roomApi.inventory({ limit: 100 }), enabled: open });
  const rooms = roomsData?.rooms || [];
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <Modal open={open} title="New maintenance request" onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          try {
            await maintenanceApi.create(form);
            toast.success('Maintenance request created');
            onDone();
            onClose();
          } catch {
            // interceptor
          } finally {
            setSaving(false);
          }
        }}
      >
        <div className="form-group">
          <label htmlFor="room">Room</label>
          <select id="room" className="form-control" value={form.room} onChange={set('room')} required>
            <option value="">Select room…</option>
            {rooms.map((r) => (
              <option key={r._id} value={r._id}>{r.roomNumber} — {r.roomType?.name || ''}</option>
            ))}
          </select>
        </div>
        <div className="form-group">
          <label htmlFor="issue">Issue</label>
          <input id="issue" className="form-control" value={form.issue} onChange={set('issue')} placeholder="AC not cooling" required />
        </div>
        <div className="row g-3">
          <div className="col-4 form-group">
            <label htmlFor="category">Category</label>
            <select id="category" className="form-control" value={form.category} onChange={set('category')}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="col-4 form-group">
            <label htmlFor="area">Area</label>
            <select id="area" className="form-control" value={form.area} onChange={set('area')}>
              {AREAS.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </div>
          <div className="col-4 form-group">
            <label htmlFor="priority">Priority</label>
            <select id="priority" className="form-control" value={form.priority} onChange={set('priority')}>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button type="button" className="ls-btn outline" onClick={onClose}>Cancel</button>
          <button type="submit" className="ls-btn gold" disabled={saving}>{saving ? 'Saving…' : 'Create request'}</button>
        </div>
      </form>
    </Modal>
  );
}

function ResolveModal({ request, onClose, onDone }) {
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (request) setNotes('');
  }, [request]);

  if (!request) return null;

  return (
    <Modal open={Boolean(request)} title={`Resolve ${request.requestNumber}`} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          try {
            const result = await maintenanceApi.resolve(request._id, notes || undefined);
            toast.success(`Resolved in ${result.request.resolutionTimeMinutes} minutes`);
            onDone();
          } catch {
            // interceptor
          } finally {
            setSaving(false);
          }
        }}
      >
        <div className="form-group">
          <label htmlFor="resolutionNotes">Resolution notes</label>
          <textarea id="resolutionNotes" className="form-control" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="What was fixed?" />
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button type="button" className="ls-btn outline" onClick={onClose}>Cancel</button>
          <button type="submit" className="ls-btn gold" disabled={saving}>{saving ? 'Resolving…' : 'Mark resolved'}</button>
        </div>
      </form>
    </Modal>
  );
}
