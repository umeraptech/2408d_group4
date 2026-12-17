import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { roomApi } from '../../api/room.api';
import { useAuth } from '../../hooks/useAuth';
import { ROOM_STATUSES } from '../../utils/constants';
import { formatMoney } from '../../utils/format';
import Badge from '../../components/common/Badge';
import Spinner from '../../components/common/Spinner';
import EmptyState from '../../components/common/EmptyState';
import Pagination from '../../components/common/Pagination';
import Modal from '../../components/common/Modal';

function roomPhoto(room) {
  return room?.image?.url || room?.roomType?.primaryImage || room?.roomType?.images?.[0]?.url || '';
}

export default function RoomsAdmin() {
  const { isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [roomModal, setRoomModal] = useState(false);
  const [editingRoom, setEditingRoom] = useState(null);
  const [typeModal, setTypeModal] = useState(false);
  const [manageTypesOpen, setManageTypesOpen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['room-inventory', { statusFilter, search, page }],
    queryFn: () => roomApi.inventory({ status: statusFilter || undefined, search: search || undefined, page, limit: 20 }),
    staleTime: 15_000,
  });
  const rooms = data?.rooms || [];
  const summary = data?.summary || {};

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['room-inventory'] });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }) => roomApi.updateRoomStatus(id, status),
    onSuccess: () => {
      toast.success('Room status updated');
      invalidate();
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const openCreate = () => {
    setEditingRoom(null);
    setRoomModal(true);
  };
  const openEdit = (room) => {
    setEditingRoom(room);
    setRoomModal(true);
  };

  return (
    <>
      <div className="ls-page-head">
        <div>
          <h1>Rooms</h1>
          <p>Inventory, types and live status.</p>
        </div>
        <div className="actions">
          {isAdmin ? (
            <>
              <button type="button" className="ls-btn outline" onClick={() => setManageTypesOpen(true)}>
                <i className="bi bi-images" /> Edit Room Type
              </button>
              <button type="button" className="ls-btn outline" onClick={() => setTypeModal(true)}>
                <i className="bi bi-plus-lg" /> Room type
              </button>
              <button type="button" className="ls-btn gold" onClick={openCreate}>
                <i className="bi bi-plus-lg" /> Add room
              </button>
            </>
          ) : null}
        </div>
      </div>

      <div className="ls-kpi-grid" style={{ marginBottom: 22 }}>
        {ROOM_STATUSES.map((s) => (
          <div className="ls-kpi" key={s}>
            <div className="kpi-top">
              <span className="kpi-label" style={{ textTransform: 'capitalize' }}>{s.replace('_', ' ')}</span>
              <span className="kpi-icon"><i className="bi bi-door-closed" /></span>
            </div>
            <div className="kpi-value">{summary[s] || 0}</div>
          </div>
        ))}
      </div>

      <div className="ls-card">
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
          <select className="ls-input" style={{ width: 200 }} value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} aria-label="Filter by status">
            <option value="">All statuses</option>
            {ROOM_STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <input
            className="ls-input"
            style={{ width: 240 }}
            placeholder="Search room number…"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            aria-label="Search room number"
          />
        </div>

        {isLoading ? (
          <Spinner label="Loading rooms…" />
        ) : rooms.length === 0 ? (
          <EmptyState icon="bi-door-closed" title="No rooms found" text="Try a different filter or add a room." />
        ) : (
          <>
            <div style={{ overflowX: 'auto' }}>
              <table className="ls-table">
                <thead>
                  <tr>
                    <th>Photo</th>
                    <th>Room</th>
                    <th>Type</th>
                    <th>Floor</th>
                    <th>Status</th>
                    <th>Change status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rooms.map((room) => {
                    const photo = roomPhoto(room);
                    return (
                      <tr key={room._id}>
                        <td>
                          {photo ? (
                            <img src={photo} alt={`Room ${room.roomNumber}`} style={{ width: 56, height: 40, objectFit: 'cover', borderRadius: 6 }} />
                          ) : (
                            <span style={{ color: '#8a8f99' }}>—</span>
                          )}
                        </td>
                        <td><strong>{room.roomNumber}</strong></td>
                        <td>{room.roomType?.name || '—'}</td>
                        <td>{room.floor}</td>
                        <td><Badge status={room.status} /></td>
                        <td>
                          <select
                            className="ls-input"
                            style={{ width: 150 }}
                            value={room.status}
                            disabled={statusMutation.isPending}
                            onChange={(e) => statusMutation.mutate({ id: room._id, status: e.target.value })}
                            aria-label={`Change status for room ${room.roomNumber}`}
                          >
                            {ROOM_STATUSES.map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <button type="button" className="ls-btn outline sm" onClick={() => openEdit(room)}>
                            <i className="bi bi-pencil" /> Edit
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination pagination={data?.pagination} onPageChange={setPage} />
          </>
        )}
      </div>

      <RoomFormModal
        open={roomModal}
        room={editingRoom}
        onClose={() => setRoomModal(false)}
        onDone={() => { invalidate(); queryClient.invalidateQueries({ queryKey: ['room-types-public'] }); }}
      />
      <CreateTypeModal open={typeModal} onClose={() => setTypeModal(false)} onDone={invalidate} />
      <ManageTypesModal open={manageTypesOpen} onClose={() => setManageTypesOpen(false)} onDone={invalidate} />
    </>
  );
}

function RoomFormModal({ open, room, onClose, onDone }) {
  const editingRoom = room || null;
  const [form, setForm] = useState({ roomNumber: '', roomType: '', floor: 1, status: 'available', notes: '' });
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [saving, setSaving] = useState(false);
  const { data } = useQuery({ queryKey: ['room-types-public'], queryFn: () => roomApi.listTypes(), enabled: open });
  const types = data?.roomTypes || [];
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  useEffect(() => {
    if (!open) return;
    setForm({
      roomNumber: room?.roomNumber || '',
      roomType: room?.roomType?._id || '',
      floor: room?.floor ?? 1,
      status: room?.status || 'available',
      notes: room?.notes || '',
    });
    setImageFile(null);
    setImagePreview('');
  }, [open, room]);

  useEffect(() => () => { if (imagePreview) URL.revokeObjectURL(imagePreview); }, [imagePreview]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const formData = new FormData();
      formData.append('roomNumber', form.roomNumber);
      formData.append('roomType', form.roomType);
      formData.append('floor', form.floor);
      if (form.status) formData.append('status', form.status);
      if (form.notes) formData.append('notes', form.notes);
      if (imageFile) formData.append('image', imageFile);

      if (editingRoom) {
        await roomApi.updateRoom(editingRoom._id, formData);
        toast.success('Room updated');
      } else {
        await roomApi.createRoom(formData);
        toast.success('Room created');
      }
      setImageFile(null);
      setImagePreview('');
      onDone();
      onClose();
    } catch {
      // interceptor
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} title={editingRoom ? `Edit room ${editingRoom.roomNumber}` : 'Add room'} onClose={onClose}>
      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label htmlFor="roomImage">Room Photo (optional)</label>
          <input
            id="roomImage"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="form-control"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                setImageFile(file);
                setImagePreview(URL.createObjectURL(file));
              }
            }}
          />
          {imagePreview && (
            <div style={{ marginTop: 10 }}>
              <img
                src={imagePreview}
                alt="Preview"
                style={{ width: 140, height: 100, objectFit: 'cover', borderRadius: 8 }}
              />
              <button
                type="button"
                onClick={() => { setImageFile(null); setImagePreview(''); }}
                style={{ display: 'block', marginTop: 6, fontSize: 12, color: '#c0392b', background: 'none', border: 0, cursor: 'pointer' }}
              >
                Remove image
              </button>
            </div>
          )}
          {editingRoom?.image?.url && !imagePreview && (
            <div style={{ marginTop: 10 }}>
              <img src={editingRoom.image.url} alt="Current" style={{ width: 140, height: 100, objectFit: 'cover', borderRadius: 8 }} />
              <small style={{ display: 'block', marginTop: 4, color: '#8a8f99' }}>Current photo (upload new to replace)</small>
            </div>
          )}
        </div>
        <div className="form-group">
          <label htmlFor="roomNumber">Room number</label>
          <input id="roomNumber" className="form-control" value={form.roomNumber} onChange={set('roomNumber')} required />
        </div>
        <div className="form-group">
          <label htmlFor="roomType">Room type</label>
          <select id="roomType" className="form-control" value={form.roomType} onChange={set('roomType')} required>
            <option value="">Select type…</option>
            {types.map((t) => (
              <option key={t._id} value={t._id}>{t.name} — {formatMoney(t.basePrice)}/night</option>
            ))}
          </select>
        </div>
        <div className="row g-3">
          <div className="col-6 form-group">
            <label htmlFor="floor">Floor</label>
            <input id="floor" type="number" className="form-control" value={form.floor} onChange={set('floor')} required />
          </div>
          <div className="col-6 form-group">
            <label htmlFor="roomStatus">Status</label>
            <select id="roomStatus" className="form-control" value={form.status} onChange={set('status')}>
              {ROOM_STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="form-group">
          <label htmlFor="roomNotes">Notes (optional)</label>
          <input id="roomNotes" className="form-control" value={form.notes} onChange={set('notes')} />
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button type="button" className="ls-btn outline" onClick={onClose}>Cancel</button>
          <button type="submit" className="ls-btn gold" disabled={saving}>{saving ? 'Saving…' : editingRoom ? 'Save changes' : 'Create room'}</button>
        </div>
      </form>
    </Modal>
  );
}

function ManageTypesModal({ open, onClose, onDone }) {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['room-types-public'],
    queryFn: () => roomApi.listTypes(),
    enabled: open,
  });
  const types = data?.roomTypes || [];
  const [selectedId, setSelectedId] = useState('');
  const type = types.find((t) => t._id === selectedId) || null;

  const [fields, setFields] = useState({ name: '', category: '', basePrice: '', capacity: 2, bedConfiguration: '', size: '', amenities: '' });
  const [newImage, setNewImage] = useState(null);
  const [newCaption, setNewCaption] = useState('');
  const [busy, setBusy] = useState(false);
  const setF = (k) => (e) => setFields((f) => ({ ...f, [k]: e.target.value }));

  useEffect(() => {
    if (!open) return;
    setSelectedId((prev) => prev || types[0]?._id || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!type) return;
    setFields({
      name: type.name || '',
      category: type.category || '',
      basePrice: type.basePrice ?? '',
      capacity: type.capacity ?? 2,
      bedConfiguration: type.bedConfiguration || '',
      size: type.size ?? '',
      amenities: (type.amenities || []).join(', '),
    });
    setNewImage(null);
    setNewCaption('');
  }, [selectedId]); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['room-types-public'] });
    onDone();
  };

  const saveDetails = async (e) => {
    e.preventDefault();
    if (!type) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('name', fields.name);
      fd.append('category', fields.category);
      fd.append('basePrice', fields.basePrice);
      fd.append('capacity', fields.capacity);
      fd.append('bedConfiguration', fields.bedConfiguration);
      if (fields.size !== '') fd.append('size', fields.size);
      fd.append('amenities', fields.amenities.split(',').map((s) => s.trim()).filter(Boolean).join(','));
      await roomApi.updateRoomType(type._id, fd);
      toast.success('Room type updated');
      refresh();
    } catch {
      // interceptor
    } finally {
      setBusy(false);
    }
  };

  const addImage = async (e) => {
    e.preventDefault();
    if (!type || !newImage) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('image', newImage);
      if (newCaption) fd.append('caption', newCaption);
      await roomApi.addRoomTypeImage(type._id, fd);
      toast.success('Image added');
      setNewImage(null);
      setNewCaption('');
      refresh();
    } catch {
      // interceptor
    } finally {
      setBusy(false);
    }
  };

  const removeImage = async (imageId) => {
    if (!type) return;
    setBusy(true);
    try {
      await roomApi.removeRoomTypeImage(type._id, imageId);
      toast.success('Image removed');
      refresh();
    } catch {
      // interceptor
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} title="Manage room types & photos" onClose={onClose} size="lg">
      {isLoading ? (
        <Spinner label="Loading room types…" />
      ) : types.length === 0 ? (
        <EmptyState icon="bi-images" title="No room types yet" text="Create a room type first, then manage its photos here." />
      ) : (
        <>
          <div className="form-group">
            <label htmlFor="manageTypeSelect">Room type</label>
            <select
              id="manageTypeSelect"
              className="form-control"
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
            >
              {types.map((t) => (
                <option key={t._id} value={t._id}>{t.name} — {formatMoney(t.basePrice)}/night</option>
              ))}
            </select>
          </div>

          {type && (
            <>
              <form onSubmit={saveDetails} style={{ marginTop: 6 }}>
                <div className="row g-3">
                  <div className="col-6 form-group">
                    <label htmlFor="mtName">Name</label>
                    <input id="mtName" className="form-control" value={fields.name} onChange={setF('name')} required />
                  </div>
                  <div className="col-6 form-group">
                    <label htmlFor="mtCategory">Category</label>
                    <input id="mtCategory" className="form-control" value={fields.category} onChange={setF('category')} />
                  </div>
                </div>
                <div className="row g-3">
                  <div className="col-4 form-group">
                    <label htmlFor="mtPrice">Base price</label>
                    <input id="mtPrice" type="number" min="0" step="0.01" className="form-control" value={fields.basePrice} onChange={setF('basePrice')} required />
                  </div>
                  <div className="col-4 form-group">
                    <label htmlFor="mtCapacity">Capacity</label>
                    <input id="mtCapacity" type="number" min="1" className="form-control" value={fields.capacity} onChange={setF('capacity')} />
                  </div>
                  <div className="col-4 form-group">
                    <label htmlFor="mtSize">Size (m²)</label>
                    <input id="mtSize" type="number" min="0" className="form-control" value={fields.size} onChange={setF('size')} />
                  </div>
                </div>
                <div className="form-group">
                  <label htmlFor="mtBed">Bed configuration</label>
                  <input id="mtBed" className="form-control" value={fields.bedConfiguration} onChange={setF('bedConfiguration')} />
                </div>
                <div className="form-group">
                  <label htmlFor="mtAmenities">Amenities (comma separated)</label>
                  <input id="mtAmenities" className="form-control" value={fields.amenities} onChange={setF('amenities')} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="submit" className="ls-btn outline" disabled={busy}>Save details</button>
                </div>
              </form>

              <h4 style={{ marginTop: 22, fontSize: 15 }}>Photo gallery</h4>
              {(type.images || []).length === 0 ? (
                <p style={{ color: '#8a8f99', fontSize: 13 }}>No photos yet — add the first one below.</p>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 12 }}>
                  {(type.images || []).map((img) => (
                    <figure key={img._id} style={{ margin: 0 }}>
                      <img src={img.url} alt={img.caption || type.name} style={{ width: '100%', height: 100, objectFit: 'cover', borderRadius: 8 }} />
                      {img.caption ? <figcaption style={{ fontSize: 12, color: '#555', marginTop: 4 }}>{img.caption}</figcaption> : null}
                      <button
                        type="button"
                        className="ls-btn ghost sm"
                        style={{ color: '#c0392b', marginTop: 4 }}
                        disabled={busy}
                        onClick={() => removeImage(img._id)}
                      >
                        <i className="bi bi-trash" /> Delete
                      </button>
                    </figure>
                  ))}
                </div>
              )}

              <form onSubmit={addImage} style={{ marginTop: 18, borderTop: '1px solid #eee', paddingTop: 16 }}>
                <div className="form-group">
                  <label htmlFor="mtNewImage">Add image</label>
                  <input
                    id="mtNewImage"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="form-control"
                    onChange={(e) => setNewImage(e.target.files?.[0] || null)}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="mtCaption">Caption (optional)</label>
                  <input id="mtCaption" className="form-control" value={newCaption} onChange={(e) => setNewCaption(e.target.value)} placeholder="e.g. King bed with city view" />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="submit" className="ls-btn gold" disabled={busy || !newImage}>Add image</button>
                </div>
              </form>
            </>
          )}
        </>
      )}
    </Modal>
  );
}

function CreateTypeModal({ open, onClose, onDone }) {
  const [form, setForm] = useState({ name: '', category: 'Deluxe', basePrice: '', capacity: 2, bedConfiguration: '1 King', size: '', amenities: '' });
  const [image, setImage] = useState(null);
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <Modal open={open} title="New room type" onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          try {
            const fd = new FormData();
            fd.append('name', form.name);
            fd.append('category', form.category);
            fd.append('basePrice', form.basePrice);
            fd.append('capacity', form.capacity);
            fd.append('bedConfiguration', form.bedConfiguration);
            if (form.size) fd.append('size', form.size);
            if (form.amenities) fd.append('amenities', form.amenities.split(',').map((s) => s.trim()).filter(Boolean).join(','));
            if (image) fd.append('image', image);
            await roomApi.createType(fd);
            toast.success('Room type created');
            onDone();
            onClose();
          } catch {
            // interceptor (503 if Cloudinary unconfigured and an image was attached)
          } finally {
            setSaving(false);
          }
        }}
      >
        <div className="form-group">
          <label htmlFor="typeName">Name</label>
          <input id="typeName" className="form-control" value={form.name} onChange={set('name')} required />
        </div>
        <div className="row g-3">
          <div className="col-6 form-group">
            <label htmlFor="category">Category</label>
            <input id="category" className="form-control" value={form.category} onChange={set('category')} required />
          </div>
          <div className="col-6 form-group">
            <label htmlFor="basePrice">Base price (USD)</label>
            <input id="basePrice" type="number" min="0" step="0.01" className="form-control" value={form.basePrice} onChange={set('basePrice')} required />
          </div>
        </div>
        <div className="row g-3">
          <div className="col-6 form-group">
            <label htmlFor="capacity">Capacity</label>
            <input id="capacity" type="number" min="1" className="form-control" value={form.capacity} onChange={set('capacity')} required />
          </div>
          <div className="col-6 form-group">
            <label htmlFor="bedConfiguration">Bed configuration</label>
            <input id="bedConfiguration" className="form-control" value={form.bedConfiguration} onChange={set('bedConfiguration')} />
          </div>
        </div>
        <div className="form-group">
          <label htmlFor="size">Size (m²)</label>
          <input id="size" type="number" min="0" className="form-control" value={form.size} onChange={set('size')} />
        </div>
        <div className="form-group">
          <label htmlFor="amenities">Amenities (comma separated)</label>
          <input id="amenities" className="form-control" value={form.amenities} onChange={set('amenities')} placeholder="wifi, minibar, ocean view" />
        </div>
        <div className="form-group">
          <label htmlFor="image">Photo (optional, uploads to Cloudinary)</label>
          <input id="image" type="file" accept="image/*" className="form-control" onChange={(e) => setImage(e.target.files?.[0] || null)} />
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button type="button" className="ls-btn outline" onClick={onClose}>Cancel</button>
          <button type="submit" className="ls-btn gold" disabled={saving}>{saving ? 'Saving…' : 'Create type'}</button>
        </div>
      </form>
    </Modal>
  );
}
