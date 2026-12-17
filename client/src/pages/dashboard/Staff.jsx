import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { userApi } from '../../api/user.api';
import { useAuth } from '../../hooks/useAuth';
import { STAFF_ROLES } from '../../utils/constants';
import { fullName } from '../../utils/format';
import Badge from '../../components/common/Badge';
import Avatar from '../../components/common/Avatar';
import Spinner from '../../components/common/Spinner';
import EmptyState from '../../components/common/EmptyState';
import Pagination from '../../components/common/Pagination';
import Modal from '../../components/common/Modal';

const EMPTY_FORM = { firstName: '', lastName: '', email: '', phone: '', staffRole: 'receptionist', password: '' };

export default function Staff() {
  const { isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const [staffRole, setStaffRole] = useState('');
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const avatarInputRef = useRef(null);
  const [avatarForId, setAvatarForId] = useState(null);
  const [uploadingAvatarId, setUploadingAvatarId] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ['staff', { staffRole, page }],
    queryFn: () => userApi.list({ role: 'staff', staffRole: staffRole || undefined, page, limit: 20 }),
    enabled: isAdmin,
  });
  const staff = data?.users || [];

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['staff'] });

  const dutyMutation = useMutation({
    mutationFn: ({ id, isOnDuty }) => userApi.updateDuty(id, isOnDuty),
    onSuccess: () => { toast.success('Duty updated'); invalidate(); },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }) => userApi.updateStatus(id, status),
    onSuccess: () => { toast.success('Status updated'); invalidate(); },
  });

  const featuredMutation = useMutation({
    mutationFn: ({ id, isFeatured }) => userApi.update(id, { isFeatured }),
    onSuccess: () => {
      toast.success('Featured status updated');
      invalidate();
      queryClient.invalidateQueries({ queryKey: ['featured-staff'] });
    },
  });

  if (!isAdmin) {
    return (
      <div className="ls-card">
        <EmptyState icon="bi-person-badge" title="Administrator access required" text="Staff management is available to administrators." />
      </div>
    );
  }

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    const targetId = avatarForId;
    if (avatarInputRef.current) avatarInputRef.current.value = '';
    if (!file || !targetId) return;
    const formData = new FormData();
    formData.append('image', file);
    setUploadingAvatarId(targetId);
    try {
      await userApi.uploadAvatar(targetId, formData);
      toast.success('Photo updated');
      invalidate();
    } catch {
      // interceptor toast
    } finally {
      setUploadingAvatarId(null);
      setAvatarForId(null);
    }
  };

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <>
      <div className="ls-page-head">
        <div>
          <h1>Staff</h1>
          <p>Team members, roles and duty status.</p>
        </div>
        <div className="actions">
          <button type="button" className="ls-btn gold" onClick={() => setCreateOpen(true)}>
            <i className="bi bi-person-plus" /> Add staff
          </button>
        </div>
      </div>

      <div className="ls-card">
        <select className="ls-input" style={{ width: 220, marginBottom: 16 }} value={staffRole} onChange={(e) => { setStaffRole(e.target.value); setPage(1); }} aria-label="Filter by staff role">
          <option value="">All roles</option>
          {STAFF_ROLES.map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>

        {isLoading ? (
          <Spinner label="Loading staff…" />
        ) : staff.length === 0 ? (
          <EmptyState icon="bi-person-badge" title="No staff found" />
        ) : (
          <>
            <div style={{ overflowX: 'auto' }}>
              <table className="ls-table">
                <thead>
                  <tr>
                    <th>Staff</th>
                    <th>Role</th>
                    <th>On duty</th>
                    <th>Featured</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {staff.map((member) => (
                    <tr key={member._id}>
                      <td>
                        <div className="guest-cell">
                          <Avatar user={member} />
                          <div>
                            <div className="g-name">{fullName(member)}</div>
                            <div className="g-mail">{member.email}</div>
                          </div>
                        </div>
                      </td>
                      <td><Badge status="info" label={member.staffRole} /></td>
                      <td>
                        <button
                          type="button"
                          className={`ls-btn sm ${member.isOnDuty ? 'gold' : 'outline'}`}
                          disabled={dutyMutation.isPending}
                          onClick={() => dutyMutation.mutate({ id: member._id, isOnDuty: !member.isOnDuty })}
                        >
                          {member.isOnDuty ? 'On duty' : 'Off duty'}
                        </button>
                      </td>
                      <td>
                        <button
                          type="button"
                          className={`ls-btn sm ${member.isFeatured ? 'gold' : 'outline'}`}
                          disabled={featuredMutation.isPending}
                          onClick={() => featuredMutation.mutate({ id: member._id, isFeatured: !member.isFeatured })}
                          title="Show on public About page"
                        >
                          <i className={`bi ${member.isFeatured ? 'bi-star-fill' : 'bi-star'}`} /> {member.isFeatured ? 'Featured' : 'Feature'}
                        </button>
                      </td>
                      <td><Badge status={member.status} /></td>
                      <td>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          <select
                            className="ls-input"
                            style={{ width: 140 }}
                            value={member.status}
                            disabled={statusMutation.isPending}
                            onChange={(e) => statusMutation.mutate({ id: member._id, status: e.target.value })}
                            aria-label={`Set status for ${fullName(member)}`}
                          >
                            <option value="active">active</option>
                            <option value="inactive">inactive</option>
                            <option value="suspended">suspended</option>
                          </select>
                          <button
                            type="button"
                            className="ls-btn outline sm"
                            disabled={uploadingAvatarId === member._id}
                            onClick={() => { setAvatarForId(member._id); avatarInputRef.current?.click(); }}
                            aria-label={`Upload photo for ${fullName(member)}`}
                          >
                            <i className="bi bi-camera" /> {uploadingAvatarId === member._id ? 'Uploading…' : 'Photo'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination pagination={data?.pagination} onPageChange={setPage} />
          </>
        )}
      </div>

      <input
        type="file"
        ref={avatarInputRef}
        accept="image/jpeg,image/png,image/webp"
        onChange={handleAvatarChange}
        style={{ display: 'none' }}
        aria-hidden="true"
        tabIndex={-1}
      />

      <Modal open={createOpen} title="Add staff member" onClose={() => setCreateOpen(false)}>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSaving(true);
            try {
              await userApi.createStaff(form);
              toast.success('Staff member created');
              invalidate();
              setForm(EMPTY_FORM);
              setCreateOpen(false);
            } catch {
              // interceptor
            } finally {
              setSaving(false);
            }
          }}
        >
          <div className="row g-3">
            <div className="col-6 form-group">
              <label htmlFor="firstName">First name</label>
              <input id="firstName" className="form-control" value={form.firstName} onChange={set('firstName')} required />
            </div>
            <div className="col-6 form-group">
              <label htmlFor="lastName">Last name</label>
              <input id="lastName" className="form-control" value={form.lastName} onChange={set('lastName')} required />
            </div>
          </div>
          <div className="form-group">
            <label htmlFor="email">Email</label>
            <input id="email" type="email" className="form-control" value={form.email} onChange={set('email')} required />
          </div>
          <div className="row g-3">
            <div className="col-6 form-group">
              <label htmlFor="phone">Phone</label>
              <input id="phone" className="form-control" value={form.phone} onChange={set('phone')} />
            </div>
            <div className="col-6 form-group">
              <label htmlFor="staffRole">Staff role</label>
              <select id="staffRole" className="form-control" value={form.staffRole} onChange={set('staffRole')}>
                {STAFF_ROLES.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="form-group">
            <label htmlFor="password">Temporary password</label>
            <input id="password" type="password" className="form-control" value={form.password} onChange={set('password')} required />
            <div style={{ fontSize: 12, color: '#8a8f99', marginTop: 4 }}>Minimum 8 characters with upper, lower, number and symbol.</div>
          </div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button type="button" className="ls-btn outline" onClick={() => setCreateOpen(false)}>Cancel</button>
            <button type="submit" className="ls-btn gold" disabled={saving}>{saving ? 'Creating…' : 'Create staff'}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
