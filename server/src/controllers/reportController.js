const Invoice = require('../models/Invoice');
const Reservation = require('../models/Reservation');
const Room = require('../models/Room');
const User = require('../models/User');
const HousekeepingTask = require('../models/HousekeepingTask');
const MaintenanceRequest = require('../models/MaintenanceRequest');
const ApiResponse = require('../utils/ApiResponse');
const { ApiError, asyncHandler } = require('../utils/errors');
const { getOrSet } = require('../services/reportCache');

function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function round1(value) {
  return Math.round((Number(value) || 0) * 10) / 10;
}

function startOfDay(d = new Date()) {
  const date = new Date(d);
  date.setHours(0, 0, 0, 0);
  return date;
}

function endOfDay(d) {
  const end = new Date(d);
  end.setHours(23, 59, 59, 999);
  return end;
}

function dateKey(d) {
  const date = startOfDay(d);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

const SERVER_TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

function guestFullName(guest) {
  if (!guest || typeof guest !== 'object') return 'Guest';
  return `${guest.firstName || ''} ${guest.lastName || ''}`.trim() || 'Guest';
}

async function occupancyForDay(dayStart, totalRooms) {
  if (!totalRooms) return 0;
  const count = await Reservation.countDocuments({
    status: { $nin: ['cancelled', 'no_show'] },
    checkIn: { $lt: endOfDay(dayStart) },
    checkOut: { $gt: startOfDay(dayStart) },
  });
  return round1((count / totalRooms) * 100);
}

async function getDashboardData() {
  const today = startOfDay();
  const sevenDaysAgo = startOfDay(new Date(today.getTime() - 6 * 24 * 60 * 60 * 1000));

  const [
    revenueRows,
    totalRooms,
    occupiedRooms,
    checkInsToday,
    checkOutsToday,
    revenue7Rows,
    roomStatusRows,
    arrivals,
    departures,
    activityReservations,
    activityTasks,
    activityMaintenance,
  ] = await Promise.all([
    Invoice.aggregate([
      { $match: { 'payments.paidAt': { $gte: today, $lte: endOfDay(today) } } },
      { $unwind: '$payments' },
      { $match: { 'payments.paidAt': { $gte: today, $lte: endOfDay(today) } } },
      { $group: { _id: null, total: { $sum: '$payments.amount' } } },
    ]),
    Room.countDocuments({ isActive: true }),
    Room.countDocuments({ status: 'occupied', isActive: true }),
    Reservation.countDocuments({ checkedInAt: { $gte: today, $lte: endOfDay(today) } }),
    Reservation.countDocuments({ checkedOutAt: { $gte: today, $lte: endOfDay(today) } }),
    Invoice.aggregate([
      { $match: { 'payments.paidAt': { $gte: sevenDaysAgo } } },
      { $unwind: '$payments' },
      { $match: { 'payments.paidAt': { $gte: sevenDaysAgo } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$payments.paidAt', timezone: SERVER_TZ } },
          revenue: { $sum: '$payments.amount' },
        },
      },
      { $sort: { _id: 1 } },
      { $project: { date: '$_id', revenue: 1, _id: 0 } },
    ]),
    Room.aggregate([
      { $match: { isActive: true } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Reservation.find({
      checkIn: { $gte: today, $lte: endOfDay(today) },
      status: { $in: ['confirmed', 'checked_in'] },
    })
      .populate('guest', 'firstName lastName')
      .populate('room', 'roomNumber')
      .sort('checkIn'),
    Reservation.find({
      checkOut: { $gte: today, $lte: endOfDay(today) },
      status: { $in: ['checked_in', 'checked_out'] },
    })
      .populate('guest', 'firstName lastName')
      .populate('room', 'roomNumber')
      .sort('checkOut'),
    Reservation.find({
      $or: [
        { checkedInAt: { $gte: today, $lte: endOfDay(today) } },
        { checkedOutAt: { $gte: today, $lte: endOfDay(today) } },
      ],
    })
      .populate('guest', 'firstName lastName')
      .populate('room', 'roomNumber'),
    HousekeepingTask.find({ createdAt: { $gte: today, $lte: endOfDay(today) } })
      .populate('room', 'roomNumber')
      .sort('-createdAt')
      .limit(10),
    MaintenanceRequest.find({ reportedAt: { $gte: today, $lte: endOfDay(today) } })
      .populate('room', 'roomNumber')
      .sort('-reportedAt')
      .limit(10),
  ]);

  const revenueByDate = {};
  revenue7Rows.forEach((r) => { revenueByDate[r.date] = round2(r.revenue); });

  const days = [];
  for (let i = 0; i < 7; i += 1) {
    const day = new Date(sevenDaysAgo.getTime() + i * 24 * 60 * 60 * 1000);
    days.push(day);
  }
  const occupancyByDay = await Promise.all(days.map((d) => occupancyForDay(d, totalRooms)));
  const revenueLast7Days = days.map((d, idx) => ({
    date: dateKey(d),
    revenue: revenueByDate[dateKey(d)] || 0,
    occupancy: occupancyByDay[idx],
  }));

  const roomStatus = { occupied: 0, available: 0, cleaning: 0, maintenance: 0, reserved: 0 };
  roomStatusRows.forEach((r) => { roomStatus[r._id] = r.count; });

  const todaysActivity = [];
  activityReservations.forEach((r) => {
    const roomNumber = r.room?.roomNumber;
    if (r.checkedInAt) {
      todaysActivity.push({
        type: 'check_in',
        time: r.checkedInAt,
        guestName: guestFullName(r.guest),
        roomNumber,
        detail: `Booking ${r.bookingId} checked in`,
        refId: r._id,
      });
    }
    if (r.checkedOutAt) {
      todaysActivity.push({
        type: 'check_out',
        time: r.checkedOutAt,
        guestName: guestFullName(r.guest),
        roomNumber,
        detail: `Booking ${r.bookingId} checked out`,
        refId: r._id,
      });
    }
  });
  activityTasks.forEach((t) => {
    todaysActivity.push({
      type: 'housekeeping',
      time: t.createdAt,
      roomNumber: t.room?.roomNumber,
      detail: `${t.taskType} task (${t.priority}) — ${t.status}`,
      refId: t._id,
    });
  });
  activityMaintenance.forEach((m) => {
    todaysActivity.push({
      type: 'maintenance',
      time: m.reportedAt || m.createdAt,
      roomNumber: m.room?.roomNumber,
      detail: `${m.requestNumber}: ${m.issue}`,
      refId: m._id,
    });
  });
  todaysActivity.sort((a, b) => new Date(b.time) - new Date(a.time));

  const arrivalsDeparturesToday = [
    ...arrivals.map((r) => ({
      type: 'arrival',
      guestName: guestFullName(r.guest),
      roomNumber: r.room?.roomNumber,
      time: r.checkIn,
      bookingId: r.bookingId,
    })),
    ...departures.map((r) => ({
      type: 'departure',
      guestName: guestFullName(r.guest),
      roomNumber: r.room?.roomNumber,
      time: r.checkOut,
      bookingId: r.bookingId,
    })),
  ].sort((a, b) => new Date(a.time) - new Date(b.time));

  return {
    kpis: {
      todaysRevenue: round2(revenueRows[0]?.total || 0),
      occupancy: totalRooms ? round1((occupiedRooms / totalRooms) * 100) : 0,
      checkInsToday,
      checkOutsToday,
    },
    revenueLast7Days,
    roomStatus,
    todaysActivity: todaysActivity.slice(0, 20),
    arrivalsDeparturesToday,
  };
}

const getDashboard = asyncHandler(async (req, res) => {
  const data = await getOrSet('reports:dashboard', getDashboardData);
  return res.status(200).json(ApiResponse.success(data, 'Dashboard data retrieved'));
});

const revenueMonthly = asyncHandler(async (req, res) => {
  const year = Number(req.query.year || req.body?.year) || new Date().getFullYear();
  const yearStart = new Date(year, 0, 1);
  const yearEnd = new Date(year, 11, 31, 23, 59, 59, 999);

  const data = await getOrSet(`reports:revenueMonthly:${year}`, async () => {
    const rows = await Invoice.aggregate([
      { $match: { 'payments.paidAt': { $gte: yearStart, $lte: yearEnd } } },
      { $unwind: '$payments' },
      { $match: { 'payments.paidAt': { $gte: yearStart, $lte: yearEnd } } },
      { $group: { _id: { $month: '$payments.paidAt' }, revenue: { $sum: '$payments.amount' } } },
      { $sort: { _id: 1 } },
    ]);
    const byMonth = {};
    rows.forEach((r) => { byMonth[r._id] = round2(r.revenue); });
    return Array.from({ length: 12 }, (_, i) => ({ month: i + 1, revenue: byMonth[i + 1] || 0 }));
  });

  return res.status(200).json(ApiResponse.success({ year, monthlyRevenue: data }, 'Monthly revenue retrieved'));
});

const revenueByRoomType = asyncHandler(async (req, res) => {
  const year = Number(req.query.year || req.body?.year) || new Date().getFullYear();
  const yearStart = new Date(year, 0, 1);

  const data = await getOrSet(`reports:revenueByRoomType:${year}`, async () => {
    const rows = await Invoice.aggregate([
      { $match: { status: 'paid', issuedAt: { $gte: yearStart } } },
      { $lookup: { from: 'reservations', localField: 'reservation', foreignField: '_id', as: 'res' } },
      { $unwind: '$res' },
      { $lookup: { from: 'roomtypes', localField: 'res.roomType', foreignField: '_id', as: 'rt' } },
      { $unwind: '$rt' },
      { $group: { _id: '$rt.name', revenue: { $sum: '$total' } } },
      { $project: { _id: 0, roomType: '$_id', revenue: 1 } },
      { $sort: { revenue: -1 } },
    ]);
    const grand = rows.reduce((sum, r) => sum + (r.revenue || 0), 0);
    return rows.map((r) => ({
      roomType: r.roomType,
      revenue: round2(r.revenue),
      percentage: grand ? round1((r.revenue / grand) * 100) : 0,
    }));
  });

  return res.status(200).json(ApiResponse.success({ revenueByRoomType: data }, 'Revenue by room type retrieved'));
});

const bookingsBySource = asyncHandler(async (req, res) => {
  const data = await getOrSet('reports:bookingsBySource', async () => {
    const rows = await Reservation.aggregate([
      { $group: { _id: '$source', count: { $sum: 1 } } },
      { $project: { _id: 0, source: '$_id', count: 1 } },
      { $sort: { count: -1 } },
    ]);
    const total = rows.reduce((sum, r) => sum + r.count, 0);
    return rows.map((r) => ({
      source: r.source || 'unknown',
      count: r.count,
      percentage: total ? round1((r.count / total) * 100) : 0,
    }));
  });

  return res.status(200).json(ApiResponse.success({ bookingsBySource: data }, 'Bookings by source retrieved'));
});

const guestDemographics = asyncHandler(async (req, res) => {
  const data = await getOrSet('reports:guestDemographics', async () => {
    const rows = await User.aggregate([
      { $match: { role: 'guest' } },
      { $group: { _id: '$country', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]);
    const total = rows.reduce((sum, r) => sum + r.count, 0);
    return rows.map((r) => ({
      region: r._id || 'Unknown',
      count: r.count,
      percentage: total ? round1((r.count / total) * 100) : 0,
    }));
  });

  return res.status(200).json(ApiResponse.success({ demographics: data }, 'Guest demographics retrieved'));
});

const occupancyTrend = asyncHandler(async (req, res) => {
  const daysParam = Math.min(90, Math.max(1, Number(req.query.days) || 30));
  const data = await getOrSet(`reports:occupancyTrend:${daysParam}`, async () => {
    const totalRooms = await Room.countDocuments({ isActive: true });
    const today = startOfDay();
    const days = [];
    for (let i = daysParam - 1; i >= 0; i -= 1) {
      days.push(new Date(today.getTime() - i * 24 * 60 * 60 * 1000));
    }
    const rates = await Promise.all(days.map((d) => occupancyForDay(d, totalRooms)));
    return days.map((d, idx) => ({ date: dateKey(d), occupancyRate: rates[idx] }));
  });

  return res.status(200).json(ApiResponse.success({ occupancyTrend: data }, 'Occupancy trend retrieved'));
});

module.exports = {
  getDashboard,
  revenueMonthly,
  revenueByRoomType,
  bookingsBySource,
  guestDemographics,
  occupancyTrend,
  // exported for tests / forecast reuse
  getDashboardData,
  occupancyForDay,
  startOfDay,
  endOfDay,
};
