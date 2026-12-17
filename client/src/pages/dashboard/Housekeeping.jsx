import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { housekeepingApi } from '../../api/housekeeping.api';
import { roomApi } from '../../api/room.api';
import { userApi } from '../../api/user.api';
import { useAuth } from '../../hooks/useAuth';
import { useSocket } from '../../hooks/useSocket';
import { HOUSEKEEPING_STATUSES, PRIORITIES } from '../../utils/constants';
import { formatDateTime, fullName } from '../../utils/format';
import Badge from '../../components/common/Badge';
import KpiCard from '../../components/common/KpiCard';
import Spinner from '../../components/common/Spinner';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';

const TASK_TYPES = ['checkout_clean', 'service_clean', 'turndown', 'deep_clean'];

export default function Housekeeping() {
  const { user, isAdmin } = useAuth();
  const { subscribe } = useSocket();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [completeTarget, setCompleteTarget] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [showReassignId, setShowReassignId] = useState(null);

  const isHousekeeper = user?.staffRole === 'housekeeping' || isAdmin;
  const canManage = isAdmin || user?.staffRole === 'manager';

  useEffect(() => {
    const handler = () => queryClient.invalidateQueries({ queryKey: ['housekeeping-tasks'] });
    const offs = ['housekeeping:taskAssigned', 'housekeeping:taskCompleted', 'housekeeping:taskUpdated'].map((e) => subscribe(e, handler));
    return () => offs.forEach((off) => off?.());
  }, [subscribe, queryClient]);

  const { data: stats } = useQuery({
    queryKey: ['housekeeping-stats'],
    queryFn: () => housekeepingApi.stats(),
    enabled: canManage,
    staleTime: 30_000,
  });

  const { data: workloadData } = useQuery({
    queryKey: ['housekeeping-workload'],
    queryFn: () => housekeepingApi.teamWorkload(),
    enabled: isAdmin,
    staleTime: 30_000,
  });

  const endpoint = user?.staffRole === 'housekeeping' && !isAdmin ? housekeepingApi.myTasks : housekeepingApi.list;
  const { data, isLoading } = useQuery({
    queryKey: ['housekeeping-tasks', { status, priority, page, mine: endpoint === housekeepingApi.myTasks }],
    queryFn: () => endpoint({ status: status || undefined, priority: priority || undefined, page, limit: 20 }),
    staleTime: 10_000,
  });
  const tasks = data?.tasks || [];

  const { data: housekeepersData } = useQuery({
    queryKey: ['housekeeping-staff'],
    queryFn: () => userApi.staffDirectory({ staffRole: 'housekeeping' }),
    enabled: canManage,
    staleTime: 60_000,
  });
  const housekeepers = housekeepersData?.users || [];

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['housekeeping-tasks'] });
    queryClient.invalidateQueries({ queryKey: ['housekeeping-stats'] });
    queryClient.invalidateQueries({ queryKey: ['housekeeping-workload'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const run = async (fn, msg, id) => {
    setBusyId(id);
    try {
      const result = await fn();
      toast.success(msg);
      invalidate();
      return result;
    } catch {
      return null;
    } finally {
      setBusyId(null);
    }
  };

  const handleAssign = (taskId, userId) => {
    if (!userId) return;
    run(() => housekeepingApi.assign(taskId, userId), 'Task assigned to housekeeper', taskId);
    setShowReassignId(null);
  };

  return (
    <>
      <div className="ls-page-head">
        <div>
          <h1>Housekeeping</h1>
          <p>Cleaning tasks, assignments and team workload.</p>
        </div>
        <div className="actions">
          {canManage ? (
            <button type="button" className="ls-btn gold" onClick={() => setCreateOpen(true)}>
              <i className="bi bi-plus-lg" /> New task
            </button>
          ) : null}
        </div>
      </div>

      {stats ? (
        <div className="ls-kpi-grid" style={{ marginBottom: 22 }}>
          <KpiCard label="Pending Today" value={stats.pending} icon="bi-hourglass-split" />
          <KpiCard label="In Progress" value={stats.inProgress} icon="bi-arrow-repeat" />
          <KpiCard label="Completed Today" value={stats.completed} icon="bi-check2-all" />
          <KpiCard label="Avg Time (min)" value={stats.avgTime} icon="bi-stopwatch" />
        </div>
      ) : null}

      <div className="ls-card">
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
          <select className="ls-input" style={{ width: 190 }} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Filter by status">
            <option value="">All statuses</option>
            {HOUSEKEEPING_STATUSES.map((s) => (
              <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
            ))}
          </select>
          <select className="ls-input" style={{ width: 170 }} value={priority} onChange={(e) => { setPriority(e.target.value); setPage(1); }} aria-label="Filter by priority">
            <option value="">All priorities</option>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </div>

        {isLoading ? (
          <Spinner label="Loading tasks…" />
        ) : tasks.length === 0 ? (
          <EmptyState icon="bi-brush" title="No housekeeping tasks" text="Checkout cleans appear here automatically." />
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="ls-table">
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Room</th>
                  <th>Priority</th>
                  <th>Assigned to</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {tasks.map((task) => {
                  const mine = String(task.assignedTo?._id || task.assignedTo || '') === String(user?._id);
                  return (
                    <tr key={task._id}>
                      <td>
                        <div className="g-name">{task.taskType.replace(/_/g, ' ')}</div>
                        {task.notes ? <div className="g-mail">{task.notes}</div> : null}
                        {(task.reportedIssues || []).length ? (
                          <div className="g-mail" style={{ color: '#a3281d' }}>
                            Issues: {task.reportedIssues.join('; ')}
                          </div>
                        ) : null}
                      </td>
                      <td>{task.room?.roomNumber || '—'}</td>
                      <td><Badge status={task.priority} /></td>
                      <td>
                        {task.assignedTo ? (
                          <div>
                            <div style={{ fontWeight: 600 }}>{fullName(task.assignedTo)}</div>
                            {canManage ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setShowReassignId(showReassignId === task._id ? null : task._id)}
                                  className="ls-btn ghost sm"
                                  style={{ marginTop: 4 }}
                                >
                                  Reassign
                                </button>
                                {showReassignId === task._id && (
                                  <select
                                    aria-label={`Reassign task for room ${task.room?.roomNumber || ''}`}
                                    onChange={(e) => handleAssign(task._id, e.target.value)}
                                    className="ls-input"
                                    style={{ marginTop: 4, width: '100%' }}
                                    defaultValue=""
                                    disabled={busyId === task._id}
                                  >
                                    <option value="">Select housekeeper…</option>
                                    {housekeepers.map((hk) => (
                                      <option key={hk._id} value={hk._id}>
                                        {fullName(hk)}
                                      </option>
                                    ))}
                                  </select>
                                )}
                              </>
                            ) : null}
                          </div>
                        ) : canManage ? (
                          <select
                            aria-label={`Assign housekeeper to task for room ${task.room?.roomNumber || ''}`}
                            onChange={(e) => handleAssign(task._id, e.target.value)}
                            className="ls-input"
                            defaultValue=""
                            disabled={busyId === task._id}
                          >
                            <option value="" disabled>Select housekeeper…</option>
                            {housekeepers.map((hk) => (
                              <option key={hk._id} value={hk._id}>
                                {fullName(hk)}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span style={{ color: '#8a8f99' }}>Unassigned</span>
                        )}
                      </td>
                      <td><Badge status={task.status} /></td>
                      <td>{formatDateTime(task.createdAt)}</td>
                      <td>
                        <TaskActions
                          task={task}
                          mine={mine}
                          canManage={canManage}
                          isHousekeeper={isHousekeeper}
                          busy={busyId === task._id}
                          onAssign={(assigneeId) => run(() => housekeepingApi.assign(task._id, assigneeId), 'Task assigned', task._id)}
                          onStart={() => run(() => housekeepingApi.start(task._id), 'Task started', task._id)}
                          onComplete={() => setCompleteTarget(task)}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {isAdmin && workloadData?.workload?.length ? (
        <div className="ls-card" style={{ marginTop: 22 }}>
          <div className="ls-card-head">
            <h3>Team workload</h3>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table className="ls-table">
              <thead>
                <tr>
                  <th>Housekeeper</th>
                  <th>Total</th>
                  <th>Completed</th>
                  <th>Pending</th>
                </tr>
              </thead>
              <tbody>
                {workloadData.workload.map((row) => (
                  <tr key={row.assignedTo}>
                    <td>{(row.name || '').trim() || '—'}</td>
                    <td>{row.total}</td>
                    <td>{row.completed}</td>
                    <td>{row.pending}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      <CreateTaskModal open={createOpen} onClose={() => setCreateOpen(false)} onDone={invalidate} />
      <CompleteTaskModal task={completeTarget} onClose={() => setCompleteTarget(null)} onDone={() => { invalidate(); setCompleteTarget(null); }} />
    </>
  );
}

function TaskActions({ task, mine, canManage, isHousekeeper, busy, onAssign, onStart, onComplete }) {
  const { data: staffData } = useQuery({
    queryKey: ['staff-housekeeping-select'],
    queryFn: () => userApi.staffDirectory({ staffRole: 'housekeeping' }),
    enabled: canManage,
  });
  const housekeepers = staffData?.users || [];
  const showAssign = canManage && !['completed', 'skipped'].includes(task.status) && housekeepers.length > 0;

  return (
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
      {showAssign ? (
        <select
          className="ls-input"
          style={{ width: 170 }}
          value=""
          disabled={busy}
          aria-label="Assign housekeeper"
          onChange={(e) => {
            if (e.target.value) onAssign(e.target.value);
          }}
        >
          <option value="">Assign…</option>
          {housekeepers.map((hk) => (
            <option key={hk._id} value={hk._id}>{fullName(hk)}</option>
          ))}
        </select>
      ) : null}
      {isHousekeeper && mine && ['pending', 'assigned'].includes(task.status) ? (
        <button type="button" className="ls-btn outline sm" disabled={busy} onClick={onStart}>Start</button>
      ) : null}
      {isHousekeeper && mine && !['completed', 'skipped'].includes(task.status) ? (
        <button type="button" className="ls-btn gold sm" disabled={busy} onClick={onComplete}>Complete</button>
      ) : null}
      {task.durationMinutes != null ? <span style={{ fontSize: 12, color: '#8a8f99' }}>{task.durationMinutes} min</span> : null}
    </div>
  );
}

function CreateTaskModal({ open, onClose, onDone }) {
  const [form, setForm] = useState({ taskType: 'service_clean', room: '', priority: 'medium', assignedTo: '', notes: '' });
  const [saving, setSaving] = useState(false);
  const { data: roomsData } = useQuery({ queryKey: ['rooms-inventory-select'], queryFn: () => roomApi.inventory({ limit: 100 }), enabled: open });
  const { data: staffData } = useQuery({ queryKey: ['staff-housekeeping-select'], queryFn: () => userApi.staffDirectory({ staffRole: 'housekeeping' }), enabled: open });
  const rooms = roomsData?.rooms || [];
  const housekeepers = staffData?.users || [];
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <Modal open={open} title="New housekeeping task" onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          try {
            await housekeepingApi.create({
              taskType: form.taskType,
              room: form.room,
              priority: form.priority,
              assignedTo: form.assignedTo || undefined,
              notes: form.notes || undefined,
            });
            toast.success('Task created');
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
          <label htmlFor="taskType">Task type</label>
          <select id="taskType" className="form-control" value={form.taskType} onChange={set('taskType')}>
            {TASK_TYPES.map((t) => (
              <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>
            ))}
          </select>
        </div>
        <div className="form-group">
          <label htmlFor="room">Room</label>
          <select id="room" className="form-control" value={form.room} onChange={set('room')} required>
            <option value="">Select room…</option>
            {rooms.map((r) => (
              <option key={r._id} value={r._id}>{r.roomNumber} — {r.roomType?.name || ''}</option>
            ))}
          </select>
        </div>
        <div className="row g-3">
          <div className="col-6 form-group">
            <label htmlFor="priority">Priority</label>
            <select id="priority" className="form-control" value={form.priority} onChange={set('priority')}>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
          <div className="col-6 form-group">
            <label htmlFor="assignedTo">Assign to</label>
            <select id="assignedTo" className="form-control" value={form.assignedTo} onChange={set('assignedTo')}>
              <option value="">Unassigned</option>
              {housekeepers.map((hk) => (
                <option key={hk._id} value={hk._id}>{fullName(hk)}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="form-group">
          <label htmlFor="notes">Notes</label>
          <textarea id="notes" className="form-control" rows={2} value={form.notes} onChange={set('notes')} />
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button type="button" className="ls-btn outline" onClick={onClose}>Cancel</button>
          <button type="submit" className="ls-btn gold" disabled={saving}>{saving ? 'Saving…' : 'Create task'}</button>
        </div>
      </form>
    </Modal>
  );
}

function CompleteTaskModal({ task, onClose, onDone }) {
  const [notes, setNotes] = useState('');
  const [issues, setIssues] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (task) {
      setNotes('');
      setIssues('');
    }
  }, [task]);

  if (!task) return null;

  return (
    <Modal open={Boolean(task)} title={`Complete task — room ${task.room?.roomNumber || ''}`} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          try {
            const reportedIssues = issues.split('\n').map((s) => s.trim()).filter(Boolean);
            const result = await housekeepingApi.complete(task._id, { notes: notes || undefined, reportedIssues });
            toast.success(
              result?.maintenanceRequests?.length
                ? `Task completed — ${result.maintenanceRequests.length} maintenance request(s) created`
                : 'Task completed'
            );
            onDone();
          } catch {
            // interceptor
          } finally {
            setSaving(false);
          }
        }}
      >
        <div className="form-group">
          <label htmlFor="completeNotes">Notes</label>
          <textarea id="completeNotes" className="form-control" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        <div className="form-group">
          <label htmlFor="reportedIssues">Maintenance issues found (one per line)</label>
          <textarea
            id="reportedIssues"
            className="form-control"
            rows={3}
            value={issues}
            onChange={(e) => setIssues(e.target.value)}
            placeholder={'Leaking shower head\nBroken lamp'}
          />
          <div style={{ fontSize: 12, color: '#8a8f99', marginTop: 4 }}>Each issue automatically creates a maintenance request.</div>
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button type="button" className="ls-btn outline" onClick={onClose}>Cancel</button>
          <button type="submit" className="ls-btn gold" disabled={saving}>{saving ? 'Completing…' : 'Complete task'}</button>
        </div>
      </form>
    </Modal>
  );
}
