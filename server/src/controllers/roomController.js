const mongoose = require('mongoose');
const Room = require('../models/Room');
const RoomType = require('../models/RoomType');
const ApiResponse = require('../utils/ApiResponse');
const { ApiError, asyncHandler } = require('../utils/errors');
const { uploadToCloudinary, deleteFromCloudinary } = require('../services/uploadService');

const CANCELLED_STATUSES = ['cancelled', 'canceled', 'cancelled_by_guest'];

function parsePagination(query) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  return { page, limit };
}

function applyPopulates(query) {
  query.populate('roomType');
  if (mongoose.modelNames().includes('Reservation')) {
    query.populate('currentReservation');
  }
  return query;
}

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function resolveRoomTypeId(value) {
  if (!value) return null;
  if (mongoose.Types.ObjectId.isValid(value) && String(value).length === 24) {
    return value;
  }
  const type = await RoomType.findOne({ name: new RegExp(`^${escapeRegExp(value)}$`, 'i') });
  return type ? type._id : null;
}

async function countByStatus() {
  const rows = await Room.aggregate([
    { $match: { isActive: true } },
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);
  const summary = { available: 0, occupied: 0, cleaning: 0, maintenance: 0, reserved: 0, total: 0 };
  rows.forEach((row) => {
    summary[row._id] = row.count;
    summary.total += row.count;
  });
  return summary;
}

const listRoomTypes = asyncHandler(async (req, res) => {
  const types = await RoomType.find({ isActive: true }).sort('name');

  const counts = await Room.aggregate([
    { $match: { isActive: true } },
    {
      $group: {
        _id: '$roomType',
        totalCount: { $sum: 1 },
        availableCount: { $sum: { $cond: [{ $eq: ['$status', 'available'] }, 1, 0] } },
      },
    },
  ]);
  const byType = new Map(counts.map((c) => [String(c._id), c]));

  const roomTypes = types.map((type) => {
    const c = byType.get(String(type._id)) || { totalCount: 0, availableCount: 0 };
    return { ...type.toJSON(), totalCount: c.totalCount, availableCount: c.availableCount };
  });

  return res
    .status(200)
    .json(ApiResponse.success({ roomTypes }, 'Room types retrieved'));
});

const getInventory = asyncHandler(async (req, res) => {
  const { page, limit } = parsePagination(req.query);
  const filter = {};

  filter.isActive = req.query.isActive === undefined ? true : req.query.isActive === 'true';
  if (req.query.floor !== undefined && req.query.floor !== '') {
    filter.floor = Number(req.query.floor);
  }
  if (req.query.status) filter.status = req.query.status;
  if (req.query.type) {
    const typeId = await resolveRoomTypeId(req.query.type);
    filter.roomType = typeId || new mongoose.Types.ObjectId();
  }
  if (req.query.search) {
    filter.roomNumber = new RegExp(escapeRegExp(req.query.search), 'i');
  }

  const [rooms, total, summary] = await Promise.all([
    applyPopulates(Room.find(filter)).sort({ floor: 1, roomNumber: 1 }).skip((page - 1) * limit).limit(limit),
    Room.countDocuments(filter),
    countByStatus(),
  ]);

  return res.status(200).json(
    ApiResponse.success(
      { rooms, pagination: { page, limit, total, pages: Math.ceil(total / limit) }, summary },
      'Room inventory retrieved'
    )
  );
});

const getStatusSummary = asyncHandler(async (req, res) => {
  const summary = await countByStatus();
  return res.status(200).json(ApiResponse.success({ summary }, 'Room status summary retrieved'));
});

const getRoomById = asyncHandler(async (req, res) => {
  const room = await applyPopulates(Room.findById(req.params.id));
  if (!room || !room.isActive) throw new ApiError(404, 'Room not found');
  return res.status(200).json(ApiResponse.success({ room }, 'Room retrieved'));
});

const getAvailability = asyncHandler(async (req, res) => {
  const params = { ...(req.body || {}), ...req.query };

  const now = new Date();
  const checkIn = params.checkIn ? new Date(params.checkIn) : now;
  const checkOut = params.checkOut
    ? new Date(params.checkOut)
    : new Date(checkIn.getTime() + 24 * 60 * 60 * 1000);
  const guests = Math.max(1, Number(params.guests) || 1);

  if (Number.isNaN(checkIn.getTime()) || Number.isNaN(checkOut.getTime())) {
    throw new ApiError(400, 'checkIn and checkOut must be valid dates');
  }
  if (checkOut <= checkIn) {
    throw new ApiError(400, 'checkOut must be after checkIn');
  }

  const roomFilter = { isActive: true };
  if (params.roomType) {
    const typeId = await resolveRoomTypeId(params.roomType);
    if (!typeId) {
      return res.status(200).json(
        ApiResponse.success(
          { checkIn: checkIn.toISOString(), checkOut: checkOut.toISOString(), guests, available: [], count: 0 },
          'Availability retrieved'
        )
      );
    }
    roomFilter.roomType = typeId;
  }

  const candidates = await applyPopulates(Room.find(roomFilter).sort({ floor: 1, roomNumber: 1 }));
  const fitsGuests = candidates.filter((room) => !room.roomType || (room.roomType.capacity || 0) >= guests);
  const candidateIds = fitsGuests.map((room) => room._id);

  let unavailableIds = new Set();
  if (candidateIds.length) {
    const reservations = mongoose.connection.collection('reservations');
    const overlapping = await reservations
      .find({
        room: { $in: candidateIds },
        status: { $nin: CANCELLED_STATUSES },
        checkIn: { $lt: checkOut },
        checkOut: { $gt: checkIn },
      })
      .toArray();
    unavailableIds = new Set(overlapping.map((r) => String(r.room)));
  }

  const available = fitsGuests.filter((room) => !unavailableIds.has(String(room._id)));

  return res.status(200).json(
    ApiResponse.success(
      {
        checkIn: checkIn.toISOString(),
        checkOut: checkOut.toISOString(),
        guests,
        available,
        count: available.length,
      },
      'Availability retrieved'
    )
  );
});

async function assertRoomTypeExists(roomTypeId) {
  if (!mongoose.Types.ObjectId.isValid(roomTypeId)) {
    throw new ApiError(400, 'Invalid roomType');
  }
  const type = await RoomType.findById(roomTypeId);
  if (!type) throw new ApiError(404, 'Room type not found');
  return type;
}

const createRoom = asyncHandler(async (req, res) => {
  const { roomNumber, roomType, floor, status, notes } = req.body;
  await assertRoomTypeExists(roomType);

  const existing = await Room.findOne({ roomNumber });
  if (existing) throw new ApiError(409, 'A room with this number already exists');

  let image;
  if (req.file) {
    const uploaded = await uploadToCloudinary(req.file, 'rooms');
    image = { url: uploaded.url, publicId: uploaded.publicId, caption: req.body.caption || '' };
  }

  const room = await Room.create({
    roomNumber,
    roomType,
    floor,
    status: status || 'available',
    notes,
    ...(image ? { image } : {}),
  });
  const populated = await applyPopulates(Room.findById(room._id));

  return res.status(201).json(ApiResponse.success({ room: populated }, 'Room created', 201));
});

function parseAmenities(value) {
  if (Array.isArray(value)) return value.map((a) => String(a).trim()).filter(Boolean);
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed.map((a) => String(a).trim()).filter(Boolean);
    } catch (err) {
      return undefined;
    }
    return trimmed.split(',').map((a) => a.trim()).filter(Boolean);
  }
  return [];
}

const createRoomType = asyncHandler(async (req, res) => {
  const body = { ...req.body };
  body.amenities = parseAmenities(body.amenities);

  const existing = await RoomType.findOne({ name: body.name });
  if (existing) throw new ApiError(409, 'A room type with this name already exists');

  let images = [];
  if (req.file) {
    const uploaded = await uploadToCloudinary(req.file, 'rooms');
    images = [{ url: uploaded.url, publicId: uploaded.publicId, caption: body.caption || '' }];
  }

  const roomType = await RoomType.create({ ...body, images });
  return res.status(201).json(ApiResponse.success({ roomType }, 'Room type created', 201));
});

const updateRoom = asyncHandler(async (req, res) => {
  const room = await Room.findById(req.params.id);
  if (!room) throw new ApiError(404, 'Room not found');

  if (req.body.roomType) await assertRoomTypeExists(req.body.roomType);

  if (req.body.roomNumber && req.body.roomNumber !== room.roomNumber) {
    const clash = await Room.findOne({ roomNumber: req.body.roomNumber, _id: { $ne: room._id } });
    if (clash) throw new ApiError(409, 'A room with this number already exists');
  }

  ['roomNumber', 'roomType', 'floor', 'status', 'notes', 'isActive'].forEach((field) => {
    if (field in req.body && req.body[field] !== undefined) room[field] = req.body[field];
  });

  if (req.file) {
    if (room.image && room.image.publicId) {
      await deleteFromCloudinary(room.image.publicId).catch(() => {});
    }
    const uploaded = await uploadToCloudinary(req.file, 'rooms');
    room.image = { url: uploaded.url, publicId: uploaded.publicId, caption: req.body.caption || '' };
  }

  await room.save();

  const populated = await applyPopulates(Room.findById(room._id));
  return res.status(200).json(ApiResponse.success({ room: populated }, 'Room updated'));
});

const updateRoomStatus = asyncHandler(async (req, res) => {
  const room = await Room.findById(req.params.id);
  if (!room || !room.isActive) throw new ApiError(404, 'Room not found');

  room.status = req.body.status;
  await room.save();

  const populated = await applyPopulates(Room.findById(room._id));
  return res.status(200).json(ApiResponse.success({ room: populated }, 'Room status updated'));
});

const deleteRoom = asyncHandler(async (req, res) => {
  const room = await Room.findById(req.params.id);
  if (!room) throw new ApiError(404, 'Room not found');

  room.isActive = false;
  await room.save();

  return res.status(200).json(ApiResponse.success({ room }, 'Room deactivated'));
});

const updateRoomType = asyncHandler(async (req, res) => {
  const roomType = await RoomType.findById(req.params.id);
  if (!roomType) throw new ApiError(404, 'Room type not found');

  const body = { ...req.body };
  if (body.amenities !== undefined) body.amenities = parseAmenities(body.amenities);

  if (body.name && body.name !== roomType.name) {
    const clash = await RoomType.findOne({ name: body.name, _id: { $ne: roomType._id } });
    if (clash) throw new ApiError(409, 'A room type with this name already exists');
  }

  ['name', 'category', 'description', 'basePrice', 'capacity', 'bedConfiguration',
   'size', 'amenities', 'isActive'].forEach((field) => {
    if (field in body && body[field] !== undefined) roomType[field] = body[field];
  });

  if (req.file) {
    if (roomType.images && roomType.images[0] && roomType.images[0].publicId) {
      await deleteFromCloudinary(roomType.images[0].publicId).catch(() => {});
    }
    const uploaded = await uploadToCloudinary(req.file, 'rooms');
    const newImage = { url: uploaded.url, publicId: uploaded.publicId, caption: body.caption || '' };
    if (roomType.images && roomType.images.length) {
      roomType.images[0] = newImage;
    } else {
      roomType.images = [newImage];
    }
  }

  await roomType.save();
  return res.status(200).json(ApiResponse.success({ roomType }, 'Room type updated'));
});

const addRoomTypeImage = asyncHandler(async (req, res) => {
  const roomType = await RoomType.findById(req.params.id);
  if (!roomType) throw new ApiError(404, 'Room type not found');
  if (!req.file) throw new ApiError(400, 'No image file provided');

  const uploaded = await uploadToCloudinary(req.file, 'rooms');
  const image = { url: uploaded.url, publicId: uploaded.publicId, caption: req.body.caption || '' };
  roomType.images.push(image);
  await roomType.save();
  const saved = roomType.images[roomType.images.length - 1];
  return res.status(200).json(ApiResponse.success({ roomType, image: saved }, 'Image added'));
});

const removeRoomTypeImage = asyncHandler(async (req, res) => {
  const roomType = await RoomType.findById(req.params.id);
  if (!roomType) throw new ApiError(404, 'Room type not found');

  const index = roomType.images.findIndex((img) => String(img._id) === String(req.params.imageId));
  if (index === -1) throw new ApiError(404, 'Image not found');

  const image = roomType.images[index];
  if (image.publicId) {
    await deleteFromCloudinary(image.publicId).catch(() => {});
  }
  roomType.images.splice(index, 1);
  await roomType.save();
  return res.status(200).json(ApiResponse.success({ roomType }, 'Image removed'));
});

module.exports = {
  listRoomTypes,
  getInventory,
  getStatusSummary,
  getRoomById,
  getAvailability,
  createRoom,
  createRoomType,
  updateRoomType,
  addRoomTypeImage,
  removeRoomTypeImage,
  updateRoom,
  updateRoomStatus,
  deleteRoom,
};
