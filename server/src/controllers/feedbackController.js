const mongoose = require('mongoose');
const Feedback = require('../models/Feedback');
const Reservation = require('../models/Reservation');
const User = require('../models/User');
const ApiResponse = require('../utils/ApiResponse');
const { ApiError, asyncHandler } = require('../utils/errors');
const { emitEvent } = require('../services/socketService');
const { notify } = require('../services/notificationService');
const { sendThankYouEmail, sendLowRatingAlertEmail, sendFeedbackReplyEmail } = require('../services/emailService');
const { logger } = require('../config/logger');
const Setting = require('../models/Setting');

function parsePagination(query) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  return { page, limit };
}

const listFeedback = asyncHandler(async (req, res) => {
  const { page, limit } = parsePagination(req.query);
  const filter = { isPublished: true };
  if (req.query.minRating) filter['ratings.overall'] = { $gte: Number(req.query.minRating) };

  const [feedback, total] = await Promise.all([
    Feedback.find(filter)
      .populate('guest', 'firstName lastName avatar')
      .sort('-createdAt')
      .skip((page - 1) * limit)
      .limit(limit),
    Feedback.countDocuments(filter),
  ]);

  return res.status(200).json(
    ApiResponse.success(
      { feedback, pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
      'Feedback retrieved'
    )
  );
});

const myFeedback = asyncHandler(async (req, res) => {
  const feedback = await Feedback.find({ guest: req.user.id })
    .populate('reservation', 'bookingId checkIn checkOut')
    .sort('-createdAt');
  return res.status(200).json(ApiResponse.success({ feedback }, 'My feedback retrieved'));
});

const feedbackStats = asyncHandler(async (req, res) => {
  const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const [avgRows, byRatingRows, sentimentRows, totalCount, recentCount] = await Promise.all([
    Feedback.aggregate([
      { $match: { isPublished: true } },
      {
        $group: {
          _id: null,
          avgOverall: { $avg: '$ratings.overall' },
          avgCleanliness: { $avg: '$ratings.cleanliness' },
          avgStaff: { $avg: '$ratings.staff' },
          avgFood: { $avg: '$ratings.food' },
          avgValue: { $avg: '$ratings.value' },
          avgLocation: { $avg: '$ratings.location' },
        },
      },
    ]),
    Feedback.aggregate([
      { $match: { isPublished: true } },
      { $group: { _id: '$ratings.overall', count: { $sum: 1 } } },
    ]),
    Feedback.aggregate([
      { $match: { isPublished: true } },
      { $group: { _id: '$sentiment', count: { $sum: 1 } } },
    ]),
    Feedback.countDocuments({ isPublished: true }),
    Feedback.countDocuments({ isPublished: true, createdAt: { $gte: monthAgo } }),
  ]);

  const byRating = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  byRatingRows.forEach((r) => {
    if (r._id != null) byRating[String(r._id)] = r.count;
  });
  const bySentiment = {};
  sentimentRows.forEach((r) => {
    if (r._id) bySentiment[r._id] = r.count;
  });

  const round1 = (n) => Math.round((Number(n) || 0) * 10) / 10;
  const avg = avgRows[0] || {};

  return res.status(200).json(
    ApiResponse.success(
      {
        avgOverall: round1(avg.avgOverall),
        avgCleanliness: round1(avg.avgCleanliness),
        avgStaff: round1(avg.avgStaff),
        avgFood: round1(avg.avgFood),
        avgValue: round1(avg.avgValue),
        avgLocation: round1(avg.avgLocation),
        totalCount,
        byRating,
        bySentiment,
        positivePct: totalCount ? round1(((bySentiment.positive || 0) / totalCount) * 100) : 0,
        negativePct: totalCount ? round1(((bySentiment.negative || 0) / totalCount) * 100) : 0,
        recentCount,
      },
      'Feedback stats retrieved'
    )
  );
});

const createFeedback = asyncHandler(async (req, res) => {
  const { reservationId, ratings, comment, wouldRecommend } = req.body;

  if (!mongoose.Types.ObjectId.isValid(reservationId)) {
    throw new ApiError(400, 'A valid reservationId is required');
  }
  const reservation = await Reservation.findById(reservationId);
  if (!reservation) throw new ApiError(404, 'Reservation not found');
  if (String(reservation.guest) !== String(req.user.id)) {
    throw new ApiError(403, 'You can only review your own stays');
  }
  if (reservation.status !== 'checked_out') {
    throw new ApiError(400, 'You can only review a completed stay');
  }

  const existing = await Feedback.findOne({ guest: req.user.id, reservation: reservation._id });
  if (existing) throw new ApiError(409, 'You have already submitted feedback for this reservation.');

  const feedback = await Feedback.create({
    guest: req.user.id,
    reservation: reservation._id,
    ratings,
    comment: comment || '',
    wouldRecommend: wouldRecommend !== false,
  });

  const populated = await Feedback.findById(feedback._id).populate('guest', 'firstName lastName email');

  try {
    const guest = populated.guest;
    await sendThankYouEmail(guest, populated);
  } catch (err) {
    logger.error(`Thank-you email failed for feedback ${feedback._id}: ${err.message}`);
  }

  if ((ratings.overall || 0) <= 2) {
    const settings = await Setting.getDocument().catch(() => null);
    if (settings?.notifications?.lowRatingAlert !== false) {
      await notify('manager', {
        type: 'feedback',
        title: 'Low guest rating received',
        message: `${populated.guest.firstName} rated their stay ${ratings.overall}/5`,
        link: '/dashboard/feedback',
      });
    }
    try {
      const managers = await User.find({ role: 'staff', staffRole: 'manager', status: 'active' }).select('email');
      for (const manager of managers) {
        await sendLowRatingAlertEmail(manager.email, populated, `${populated.guest.firstName} ${populated.guest.lastName}`);
      }
    } catch (err) {
      logger.error(`Low rating manager email failed: ${err.message}`);
    }
  }

  emitEvent('feedback:new', {
    feedbackId: String(feedback._id),
    guestName: `${populated.guest.firstName} ${populated.guest.lastName}`.trim(),
    overall: ratings.overall,
    sentiment: feedback.sentiment,
  });

  return res.status(201).json(ApiResponse.success({ feedback: populated }, 'Feedback submitted', 201));
});

const replyFeedback = asyncHandler(async (req, res) => {
  const feedback = await Feedback.findById(req.params.id);
  if (!feedback) throw new ApiError(404, 'Feedback not found');

  feedback.staffReply = {
    text: req.body.text,
    repliedBy: req.user.id,
    repliedAt: new Date(),
  };
  await feedback.save();

  const populated = await Feedback.findById(feedback._id)
    .populate('guest', 'firstName lastName email')
    .populate('staffReply.repliedBy', 'firstName lastName');

  if (populated?.guest?.email) {
    try {
      await sendFeedbackReplyEmail(populated.guest, populated, populated.staffReply?.repliedBy || req.user);
    } catch (err) {
      logger.warn(`Failed to send feedback reply email: ${err.message}`);
    }
  }

  return res.status(200).json(ApiResponse.success({ feedback: populated }, 'Reply added'));
});

module.exports = { listFeedback, myFeedback, feedbackStats, createFeedback, replyFeedback };
