const mongoose = require('mongoose');
const Reservation = require('../models/Reservation');
const Room = require('../models/Room');
const RoomType = require('../models/RoomType');
const User = require('../models/User');
const ServiceCharge = require('../models/ServiceCharge');
const Settings = require('../models/Settings');
const Invoice = require('../models/Invoice');
const ApiResponse = require('../utils/ApiResponse');
const { ApiError, asyncHandler } = require('../utils/errors');
const bookingService = require('../services/bookingService');
const invoiceService = require('../services/invoiceService');
const { emitReservationEvent } = require('../services/socketService');
const {
  sendBookingConfirmation,
  sendCheckInConfirmation,
  sendCancellationEmail,
  sendInvoiceEmail,
} = require('../services/emailService');
const { logger } = require('../config/logger');
const { notify } = require('../services/notificationService');
const { notifyDashboard } = require('../services/reportCache');
const { emitToHousekeeping, emitToUser } = require('../services/socketService');
const { findBestStaffMember } = require('../services/autoAssignService');
const HousekeepingTask = require('../models/HousekeepingTask');
const Setting = require('../models/Setting');

function parsePagination(query) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  return { page, limit };
}

function applyPopulates(query) {
  return query.populate('guest').populate('room').populate('roomType').populate('createdBy');
}

function assertCanView(req, reservation) {
  if (!req.user) throw new ApiError(401, 'Authentication required');
  if (req.user.role === 'guest' && String(reservation.guest) !== String(req.user.id)) {
    throw new ApiError(403, 'You do not have permission to access this reservation');
  }
}

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function endOfDay(d) {
  const end = new Date(d);
  end.setHours(23, 59, 59, 999);
  return end;
}

async function normalizeServices(services = []) {
  const normalized = [];
  for (const svc of services || []) {
    if (svc.serviceChargeId) {
      const charge = await ServiceCharge.findById(svc.serviceChargeId);
      if (!charge || !charge.isActive) throw new ApiError(400, 'Invalid service charge');
      normalized.push({
        description: charge.name,
        quantity: svc.quantity || 1,
        unitPrice: charge.price,
      });
    } else {
      if (!svc.description || svc.unitPrice == null) {
        throw new ApiError(400, 'Each service requires a description and unitPrice');
      }
      normalized.push({
        description: svc.description,
        quantity: svc.quantity || 1,
        unitPrice: svc.unitPrice,
      });
    }
  }
  return normalized;
}

async function assertCapacity(roomType, adults, children) {
  const pax = (adults || 1) + (children || 0);
  if (roomType.capacity && pax > roomType.capacity) {
    throw new ApiError(400, `This room sleeps ${roomType.capacity} guest(s); ${pax} requested`);
  }
}

const listReservations = asyncHandler(async (req, res) => {
  const { page, limit } = parsePagination(req.query);
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.guest) filter.guest = req.query.guest;
  if (req.query.room) filter.room = req.query.room;
  if (req.query.source) filter.source = req.query.source;
  if (req.query.from || req.query.to) {
    filter.checkIn = {};
    if (req.query.from) filter.checkIn.$gte = new Date(req.query.from);
    if (req.query.to) filter.checkIn.$lte = endOfDay(new Date(req.query.to));
  }

  const [reservations, total] = await Promise.all([
    applyPopulates(Reservation.find(filter)).sort('-createdAt').skip((page - 1) * limit).limit(limit),
    Reservation.countDocuments(filter),
  ]);

  return res.status(200).json(
    ApiResponse.success(
      { reservations, pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
      'Reservations retrieved'
    )
  );
});

const myReservations = asyncHandler(async (req, res) => {
  const { page, limit } = parsePagination(req.query);
  const filter = { guest: req.user.id };
  if (req.query.status) filter.status = req.query.status;

  const [reservations, total] = await Promise.all([
    applyPopulates(Reservation.find(filter)).sort('-createdAt').skip((page - 1) * limit).limit(limit),
    Reservation.countDocuments(filter),
  ]);

  return res.status(200).json(
    ApiResponse.success(
      { reservations, pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
      'My reservations retrieved'
    )
  );
});

const todayReservations = asyncHandler(async (req, res) => {
  const start = startOfToday();
  const end = endOfDay(start);

  const [arrivals, departures] = await Promise.all([
    applyPopulates(
      Reservation.find({ checkIn: { $gte: start, $lte: end }, status: { $nin: ['cancelled', 'no_show'] } }).sort('checkIn')
    ),
    applyPopulates(
      Reservation.find({ checkOut: { $gte: start, $lte: end }, status: { $nin: ['cancelled', 'no_show'] } }).sort('checkOut')
    ),
  ]);

  return res.status(200).json(
    ApiResponse.success({ arrivals, departures, date: start.toISOString().slice(0, 10) }, 'Today\u2019s arrivals and departures retrieved')
  );
});

const reservationStats = asyncHandler(async (req, res) => {
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const [totalBookings, thisMonth, byStatusRows, bySourceRows] = await Promise.all([
    Reservation.countDocuments(),
    Reservation.countDocuments({ createdAt: { $gte: monthStart } }),
    Reservation.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Reservation.aggregate([{ $group: { _id: '$source', count: { $sum: 1 } } }]),
  ]);

  const byStatus = {};
  byStatusRows.forEach((r) => { byStatus[r._id] = r.count; });
  const bySource = {};
  bySourceRows.forEach((r) => { bySource[r._id] = r.count; });

  return res.status(200).json(
    ApiResponse.success({ totalBookings, thisMonth, byStatus, bySource }, 'Reservation stats retrieved')
  );
});

const getReservation = asyncHandler(async (req, res) => {
  const reservation = await applyPopulates(Reservation.findById(req.params.id));
  if (!reservation) throw new ApiError(404, 'Reservation not found');
  assertCanView(req, reservation);
  return res.status(200).json(ApiResponse.success({ reservation }, 'Reservation retrieved'));
});

const createReservation = asyncHandler(async (req, res) => {
  const body = req.body;
  const roomId = body.roomId || body.room;

  let guestId = body.guestId || body.guest;
  if (req.user?.role === 'guest') {
    if (guestId && String(guestId) !== String(req.user.id)) {
      throw new ApiError(403, 'Guests can only book for themselves');
    }
    guestId = req.user.id;
  }
  if (!guestId) throw new ApiError(400, 'guestId is required');

  const guestUser = await User.findById(guestId);
  if (!guestUser) throw new ApiError(404, 'Guest not found');
  if (guestUser.role !== 'guest') throw new ApiError(400, 'Bookings must be made for a guest account');

  if (!roomId || !mongoose.Types.ObjectId.isValid(roomId)) throw new ApiError(400, 'A valid roomId is required');
  const room = await Room.findById(roomId);
  if (!room || !room.isActive) throw new ApiError(404, 'Room not found');

  const roomType = await RoomType.findById(room.roomType);
  if (!roomType || !roomType.isActive) throw new ApiError(404, 'Room type not found');

  const checkIn = new Date(body.checkIn);
  const checkOut = new Date(body.checkOut);
  if (Number.isNaN(checkIn.getTime()) || Number.isNaN(checkOut.getTime())) {
    throw new ApiError(400, 'checkIn and checkOut must be valid dates');
  }
  if (checkOut <= checkIn) throw new ApiError(400, 'checkOut must be after checkIn');

  const adults = body.adults || 1;
  const children = body.children || 0;
  await assertCapacity(roomType, adults, children);

  await bookingService.assertAvailable(room._id, checkIn, checkOut);

  const services = await normalizeServices(body.services);
  const pricing = await bookingService.calculatePrice({ roomType, checkIn, checkOut, services });

  const reservation = await Reservation.create({
    guest: guestUser._id,
    room: room._id,
    roomType: roomType._id,
    checkIn,
    checkOut,
    nights: pricing.nights,
    adults,
    children,
    status: 'pending',
    source: body.source || (req.user && req.user.role !== 'guest' ? 'walk_in' : 'website'),
    specialRequests: body.specialRequests || '',
    services,
    priceAtBooking: pricing.priceAtBooking,
    totalAmount: pricing.totalAmount,
    createdBy: req.user?.id || guestUser._id,
  });

  if (bookingService.isToday(checkIn)) {
    room.status = 'reserved';
    room.currentReservation = reservation._id;
    await room.save();
  }

  let invoice = null;
  try {
    invoice = await invoiceService.generateFromReservation(reservation);
  } catch (err) {
    logger.error(`Draft invoice generation failed for ${reservation.bookingId}: ${err.message}`);
  }

  const populated = await applyPopulates(Reservation.findById(reservation._id));

  emitReservationEvent('reservation:created', {
    reservationId: String(reservation._id),
    bookingId: reservation.bookingId,
    guestName: `${guestUser.firstName} ${guestUser.lastName}`.trim(),
    roomNumber: room.roomNumber,
    checkIn: checkIn.toISOString(),
  });

  try {
    const settingsDoc = await Setting.getDocument();
    if (settingsDoc.notifications?.newBookingAlert !== false) {
      const payload = {
        type: 'booking',
        title: `New booking ${reservation.bookingId}`,
        message: `${guestUser.firstName} ${guestUser.lastName} booked room ${room.roomNumber}`,
        link: '/dashboard/reservations',
      };
      await notify('admin', payload);
      await notify('receptionist', payload);
    }
  } catch (err) {
    logger.error(`Booking notifications failed: ${err.message}`);
  }
  notifyDashboard('reservation:created');

  return res.status(201).json(
    ApiResponse.success(
      {
        reservation: populated,
        invoice: invoice
          ? { _id: invoice._id, invoiceNumber: invoice.invoiceNumber, status: invoice.status, total: invoice.total }
          : null,
      },
      'Reservation created',
      201
    )
  );
});

const updateReservation = asyncHandler(async (req, res) => {
  const reservation = await Reservation.findById(req.params.id);
  if (!reservation) throw new ApiError(404, 'Reservation not found');
  assertCanView(req, reservation);

  if (['checked_out', 'cancelled'].includes(reservation.status)) {
    throw new ApiError(400, `A ${reservation.status} reservation cannot be modified`);
  }

  const isGuest = req.user.role === 'guest';
  if (isGuest) {
    const cfg = await Settings.getSettings();
    const cutoffMs = (cfg.cancellationCutoffHours ?? 24) * 60 * 60 * 1000;
    if (Date.now() > reservation.checkIn.getTime() - cutoffMs) {
      throw new ApiError(403, 'Guest modifications are closed within 24 hours of check-in');
    }
  }

  const body = req.body;
  const newRoomId = body.roomId || body.room || reservation.room;
  const newCheckIn = body.checkIn ? new Date(body.checkIn) : reservation.checkIn;
  const newCheckOut = body.checkOut ? new Date(body.checkOut) : reservation.checkOut;

  const room = await Room.findById(newRoomId);
  if (!room || !room.isActive) throw new ApiError(404, 'Room not found');
  const roomType = await RoomType.findById(room.roomType);
  if (!roomType) throw new ApiError(404, 'Room type not found');

  const adults = body.adults != null ? body.adults : reservation.adults;
  const children = body.children != null ? body.children : reservation.children;
  await assertCapacity(roomType, adults, children);

  const datesOrRoomChanged =
    String(newRoomId) !== String(reservation.room) ||
    newCheckIn.getTime() !== reservation.checkIn.getTime() ||
    newCheckOut.getTime() !== reservation.checkOut.getTime();
  if (datesOrRoomChanged) {
    await bookingService.assertAvailable(room._id, newCheckIn, newCheckOut, reservation._id);
  }

  const services = body.services !== undefined ? await normalizeServices(body.services) : reservation.services;
  const pricing = await bookingService.calculatePrice({
    roomType,
    checkIn: newCheckIn,
    checkOut: newCheckOut,
    services,
  });

  reservation.room = room._id;
  reservation.roomType = roomType._id;
  reservation.checkIn = newCheckIn;
  reservation.checkOut = newCheckOut;
  reservation.adults = adults;
  reservation.children = children;
  reservation.specialRequests = body.specialRequests != null ? body.specialRequests : reservation.specialRequests;
  reservation.services = services;
  reservation.priceAtBooking = pricing.priceAtBooking;
  reservation.totalAmount = pricing.totalAmount;
  if (!isGuest && body.source) reservation.source = body.source;
  await reservation.save();

  try {
    const invoice = await require('../models/Invoice').findOne({ reservation: reservation._id, status: 'draft' });
    if (invoice) await invoiceService.syncDraftInvoiceFromReservation(invoice, reservation);
  } catch (err) {
    logger.error(`Draft invoice sync failed for ${reservation.bookingId}: ${err.message}`);
  }

  emitReservationEvent('reservation:updated', {
    reservationId: String(reservation._id),
    bookingId: reservation.bookingId,
    roomNumber: room.roomNumber,
  });

  const populated = await applyPopulates(Reservation.findById(reservation._id));
  return res.status(200).json(ApiResponse.success({ reservation: populated }, 'Reservation updated'));
});

const confirmReservation = asyncHandler(async (req, res) => {
  const reservation = await Reservation.findById(req.params.id);
  if (!reservation) throw new ApiError(404, 'Reservation not found');
  if (reservation.status !== 'pending') {
    throw new ApiError(400, `Cannot confirm a reservation with status ${reservation.status}`);
  }

  reservation.status = 'confirmed';
  await reservation.save();

  const room = await Room.findById(reservation.room);
  if (room && bookingService.isToday(reservation.checkIn)) {
    room.status = 'reserved';
    room.currentReservation = reservation._id;
    await room.save();
  }

  const populated = await applyPopulates(Reservation.findById(reservation._id));
  try {
    const guest = await User.findById(reservation.guest);
    if (guest) {
      await sendBookingConfirmation(guest, populated);
      reservation.confirmationSentAt = new Date();
      await reservation.save();
    }
  } catch (err) {
    logger.error(`Booking confirmation email failed for ${reservation.bookingId}: ${err.message}`);
  }

  emitReservationEvent('reservation:confirmed', {
    reservationId: String(reservation._id),
    bookingId: reservation.bookingId,
    roomNumber: room ? room.roomNumber : undefined,
  });

  try {
    await notify('receptionist', {
      type: 'booking',
      title: `Booking confirmed ${reservation.bookingId}`,
      message: `Reservation for room ${room ? room.roomNumber : ''} has been confirmed.`,
      link: '/dashboard/reservations',
    });
    await notify(String(reservation.guest), {
      type: 'booking',
      title: `Booking ${reservation.bookingId} confirmed`,
      message: `Your reservation for room ${room ? room.roomNumber : ''} has been confirmed.`,
      link: '/guest/bookings',
    });
  } catch (err) {
    logger.error(`Confirmation notification failed: ${err.message}`);
  }
  notifyDashboard('reservation:confirmed');

  const refreshed = await applyPopulates(Reservation.findById(reservation._id));
  return res.status(200).json(ApiResponse.success({ reservation: refreshed }, 'Reservation confirmed'));
});

const checkInReservation = asyncHandler(async (req, res) => {
  const reservation = await Reservation.findById(req.params.id);
  if (!reservation) throw new ApiError(404, 'Reservation not found');
  if (!['confirmed', 'pending'].includes(reservation.status)) {
    throw new ApiError(400, `Cannot check in a reservation with status ${reservation.status}`);
  }

  const room = await Room.findById(reservation.room);
  if (!room) throw new ApiError(404, 'Room not found');

  reservation.status = 'checked_in';
  reservation.checkedInAt = new Date();
  reservation.keyCode = String(Math.floor(100000 + Math.random() * 900000));
  reservation.keyIssuedAt = new Date();
  await reservation.save();

  room.status = 'occupied';
  room.currentReservation = reservation._id;
  await room.save();

  emitReservationEvent('reservation:checkedIn', {
    reservationId: String(reservation._id),
    bookingId: reservation.bookingId,
    roomNumber: room.roomNumber,
  });

  await notify('housekeeping', {
    type: 'check_in',
    title: 'Guest checked in',
    message: `Room ${room.roomNumber} now occupied`,
    link: '/dashboard/housekeeping',
  });
  notifyDashboard('reservation:checkedIn');

  try {
    const guest = await User.findById(reservation.guest);
    const populated = await applyPopulates(Reservation.findById(reservation._id));
    if (guest) await sendCheckInConfirmation(guest, populated);
  } catch (err) {
    logger.error(`Check-in email failed for ${reservation.bookingId}: ${err.message}`);
  }

  const populated = await applyPopulates(Reservation.findById(reservation._id));
  return res.status(200).json(
    ApiResponse.success({ reservation: populated, keyCode: reservation.keyCode }, 'Checked in successfully')
  );
});

const checkOutReservation = asyncHandler(async (req, res) => {
  const reservation = await Reservation.findById(req.params.id);
  if (!reservation) throw new ApiError(404, 'Reservation not found');
  if (reservation.status !== 'checked_in') {
    throw new ApiError(400, `Cannot check out a reservation with status ${reservation.status}`);
  }

  const room = await Room.findById(reservation.room);
  if (!room) throw new ApiError(404, 'Room not found');

  reservation.status = 'checked_out';
  reservation.checkedOutAt = new Date();
  reservation.keyCode = null; // invalidate digital key at check-out
  await reservation.save();

  room.status = 'cleaning';
  room.currentReservation = null;
  await room.save();

  // Auto-create the checkout cleaning task. Urgent when the next guest for
  // this room arrives today or tomorrow.
  const tomorrowEnd = endOfDay(new Date(startOfToday().getTime() + 24 * 60 * 60 * 1000));
  const nextReservation = await Reservation.findOne({
    room: reservation.room,
    _id: { $ne: reservation._id },
    status: { $in: ['pending', 'confirmed'] },
    checkIn: { $gte: startOfToday(), $lte: tomorrowEnd },
  }).sort('checkIn');
  const taskPriority = nextReservation ? 'urgent' : 'medium';
  const housekeepingTask = await HousekeepingTask.create({
    taskType: 'checkout_clean',
    room: reservation.room,
    priority: taskPriority,
    status: 'pending',
    notes: `Checkout clean for booking ${reservation.bookingId}`,
    createdBy: req.user.id,
  });

  // Smart auto-assignment: least-busy on-duty housekeeper.
  const bestHousekeeperId = await findBestStaffMember('housekeeping', 'HousekeepingTask');
  if (bestHousekeeperId) {
    housekeepingTask.assignedTo = bestHousekeeperId;
    housekeepingTask.status = 'assigned';
    await housekeepingTask.save();
    await notify(String(bestHousekeeperId), {
      type: 'housekeeping',
      title: `New checkout clean auto-assigned — room ${room.roomNumber}`,
      message: `Booking ${reservation.bookingId} checked out.`,
      link: '/dashboard/housekeeping',
    });
    emitToUser(String(bestHousekeeperId), 'housekeeping:taskAssigned', {
      taskId: String(housekeepingTask._id),
      roomNumber: room.roomNumber,
      assignedTo: String(bestHousekeeperId),
      priority: taskPriority,
    });
  }

  emitToHousekeeping('housekeeping:taskAssigned', {
    taskId: String(housekeepingTask._id),
    roomNumber: room.roomNumber,
    assignedTo: housekeepingTask.assignedTo ? String(housekeepingTask.assignedTo) : null,
    priority: taskPriority,
  });
  if (taskPriority === 'urgent') {
    await notify('housekeeping', {
      type: 'housekeeping',
      title: `Urgent checkout clean — room ${room.roomNumber}`,
      message: `Next guest arriving soon for booking ${reservation.bookingId} check-out.`,
      link: '/dashboard/housekeeping',
    });
  }

  const invoice = await invoiceService.generateFromReservation(reservation, { finalize: true });

  if (invoice) {
    reservation.paymentStatus =
      invoice.status === 'paid' ? 'paid' : invoice.amountPaid > 0 ? 'partial' : reservation.paymentStatus;
    await reservation.save();
  }

  // Email the final invoice PDF to the guest (never fail check-out on email errors)
  if (invoice) {
    try {
      const guest = await User.findById(reservation.guest);
      if (guest) {
        const invoicePdfBuffer = await invoiceService.buildInvoicePdfBuffer(invoice);
        await sendInvoiceEmail(guest, invoicePdfBuffer, invoice);
        invoice.emailedAt = new Date();
        await invoice.save();
        logger.info(`Invoice ${invoice.invoiceNumber} emailed to ${guest.email}`);
      }
    } catch (err) {
      logger.warn(`Failed to email invoice on check-out: ${err.message}`);
    }
  }

  emitReservationEvent('reservation:checkedOut', {
    reservationId: String(reservation._id),
    bookingId: reservation.bookingId,
    roomNumber: room.roomNumber,
    invoiceId: invoice ? String(invoice._id) : null,
  });

  await notify('housekeeping', {
    type: 'housekeeping',
    title: `Room ${room.roomNumber} needs cleaning`,
    message: `Booking ${reservation.bookingId} checked out.`,
    link: '/dashboard/housekeeping',
  });
  if (invoice) {
    await notify(String(reservation.guest), {
      type: 'payment',
      title: `Invoice ${invoice.invoiceNumber} issued`,
      message: `Total $${Number(invoice.total || 0).toFixed(2)} due by ${invoice.dueAt ? new Date(invoice.dueAt).toISOString().slice(0, 10) : ''}`.trim(),
      link: '/guest/bookings',
    });
  }

  notifyDashboard('reservation:checkedOut');

  const populated = await applyPopulates(Reservation.findById(reservation._id));
  return res
    .status(200)
    .json(ApiResponse.success({ reservation: populated, invoice, housekeepingTask }, 'Checked out successfully'));
});

const cancelReservation = asyncHandler(async (req, res) => {
  const reservation = await Reservation.findById(req.params.id);
  if (!reservation) throw new ApiError(404, 'Reservation not found');
  assertCanView(req, reservation);

  if (reservation.status === 'checked_in') {
    throw new ApiError(400, 'A checked-in reservation cannot be cancelled; complete check-out instead');
  }
  if (['checked_out', 'cancelled', 'no_show'].includes(reservation.status)) {
    throw new ApiError(400, `A ${reservation.status} reservation cannot be cancelled`);
  }

  const settingsDoc = await Setting.getDocument();
  const cancellationHours = settingsDoc.policies?.cancellationHours ?? 48;
  const cancellationFee = settingsDoc.policies?.noShowFee ?? 100;
  const hoursUntilCheckIn = (reservation.checkIn.getTime() - Date.now()) / (1000 * 60 * 60);
  const isLate = hoursUntilCheckIn < cancellationHours;
  const isGuest = req.user.role === 'guest';
  const applyFee = isLate && (isGuest ? true : Boolean(req.body.applyFee));

  reservation.status = 'cancelled';
  reservation.cancelledAt = new Date();
  reservation.cancellationReason = req.body.reason || '';
  await reservation.save();

  const room = await Room.findById(reservation.room);
  if (room && room.currentReservation && String(room.currentReservation) === String(reservation._id)) {
    room.currentReservation = null;
    if (room.status === 'reserved') room.status = 'available';
    await room.save();
  }

  let feeInvoice = null;
  if (applyFee && cancellationFee > 0) {
    try {
      let invoice = await Invoice.findOne({ reservation: reservation._id });
      if (!invoice) {
        invoice = await invoiceService.generateFromReservation(reservation);
      }
      if (invoice && invoice.status !== 'paid' && invoice.status !== 'cancelled') {
        invoice.lineItems.push({
          description: 'Late cancellation fee',
          category: 'fee',
          quantity: 1,
          unitPrice: cancellationFee,
        });
        invoice.status = invoice.amountPaid > 0 ? 'partial' : 'issued';
        invoice.dueAt = invoice.dueAt || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
        await invoice.save();
        feeInvoice = invoice;
      }
    } catch (err) {
      logger.error(`Cancellation fee invoice update failed for ${reservation.bookingId}: ${err.message}`);
    }
  }

  emitReservationEvent('reservation:cancelled', {
    reservationId: String(reservation._id),
    bookingId: reservation.bookingId,
    roomNumber: room ? room.roomNumber : undefined,
  });

  await notify('admin', {
    type: 'booking',
    title: `Booking cancelled ${reservation.bookingId}`,
    message: reservation.cancellationReason || 'A booking was cancelled.',
    link: '/dashboard/reservations',
  });
  notifyDashboard('reservation:cancelled');

  try {
    const guest = await User.findById(reservation.guest);
    const populated = await applyPopulates(Reservation.findById(reservation._id));
    if (guest) await sendCancellationEmail(guest, populated);
  } catch (err) {
    logger.error(`Cancellation email failed for ${reservation.bookingId}: ${err.message}`);
  }

  const populated = await applyPopulates(Reservation.findById(reservation._id));
  return res.status(200).json(
    ApiResponse.success(
      { reservation: populated, feeApplied: applyFee, cancellationFee: applyFee ? cancellationFee : 0, invoice: feeInvoice },
      'Reservation cancelled'
    )
  );
});

const noShowReservation = asyncHandler(async (req, res) => {
  const reservation = await Reservation.findById(req.params.id);
  if (!reservation) throw new ApiError(404, 'Reservation not found');

  if (['checked_out', 'cancelled', 'no_show'].includes(reservation.status)) {
    throw new ApiError(400, `Cannot mark a ${reservation.status} reservation as no-show`);
  }

  reservation.status = 'no_show';
  reservation.keyCode = null;
  await reservation.save();

  const room = await Room.findById(reservation.room);
  if (room && room.currentReservation && String(room.currentReservation) === String(reservation._id)) {
    room.currentReservation = null;
    if (['reserved', 'occupied'].includes(room.status)) room.status = 'available';
    await room.save();
  }

  const settingsDoc = await Setting.getDocument();
  const noShowFee = settingsDoc.policies?.noShowFee ?? 100;

  let invoice = await Invoice.findOne({ reservation: reservation._id });
  if (!invoice) {
    invoice = await invoiceService.generateFromReservation(reservation);
  }
  if (invoice && invoice.status !== 'paid' && invoice.status !== 'cancelled') {
    invoice.lineItems.push({
      description: 'No-show fee',
      category: 'fee',
      quantity: 1,
      unitPrice: noShowFee,
    });
    invoice.status = invoice.amountPaid > 0 ? 'partial' : 'issued';
    invoice.dueAt = invoice.dueAt || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await invoice.save();

    try {
      const guest = await User.findById(reservation.guest);
      if (guest) {
        const pdfBuffer = await invoiceService.buildInvoicePdfBuffer(invoice, reservation);
        await sendInvoiceEmail(guest, pdfBuffer, invoice);
        invoice.emailedAt = new Date();
        await invoice.save();
      }
    } catch (err) {
      logger.warn(`Failed to email no-show invoice: ${err.message}`);
    }
  }

  emitReservationEvent('reservation:updated', {
    reservationId: String(reservation._id),
    bookingId: reservation.bookingId,
    roomNumber: room ? room.roomNumber : undefined,
    action: 'no_show',
  });
  notifyDashboard('reservation:noShow');

  const populated = await applyPopulates(Reservation.findById(reservation._id));
  return res.status(200).json(ApiResponse.success({ reservation: populated, invoice }, 'Marked as no-show'));
});

module.exports = {
  listReservations,
  myReservations,
  todayReservations,
  reservationStats,
  getReservation,
  createReservation,
  updateReservation,
  confirmReservation,
  checkInReservation,
  checkOutReservation,
  cancelReservation,
  noShowReservation,
};
