const mongoose = require('mongoose');

const SENTIMENTS = ['positive', 'neutral', 'negative'];

const ratingsSchema = new mongoose.Schema(
  {
    overall: { type: Number, min: 1, max: 5 },
    cleanliness: { type: Number, min: 1, max: 5 },
    staff: { type: Number, min: 1, max: 5 },
    food: { type: Number, min: 1, max: 5 },
    value: { type: Number, min: 1, max: 5 },
    location: { type: Number, min: 1, max: 5 },
  },
  { _id: false }
);

const staffReplySchema = new mongoose.Schema(
  {
    text: { type: String, trim: true, default: '' },
    repliedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    repliedAt: { type: Date },
  },
  { _id: false }
);

const feedbackSchema = new mongoose.Schema(
  {
    guest: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    reservation: { type: mongoose.Schema.Types.ObjectId, ref: 'Reservation', required: true },
    ratings: { type: ratingsSchema, required: true },
    comment: { type: String, trim: true, default: '', maxlength: 2000 },
    wouldRecommend: { type: Boolean, default: true },
    sentiment: { type: String, enum: SENTIMENTS },
    isPublished: { type: Boolean, default: true },
    staffReply: { type: staffReplySchema, default: undefined },
  },
  { timestamps: true }
);

feedbackSchema.index({ guest: 1 });
feedbackSchema.index({ reservation: 1 });
feedbackSchema.index({ createdAt: -1 });
feedbackSchema.index({ 'ratings.overall': -1 });

feedbackSchema.pre('save', function deriveSentiment() {
  const overall = this.ratings?.overall;
  if (overall == null) return;
  if (overall >= 4) this.sentiment = 'positive';
  else if (overall === 3) this.sentiment = 'neutral';
  else this.sentiment = 'negative';
});

const Feedback = mongoose.models.Feedback || mongoose.model('Feedback', feedbackSchema);
Feedback.SENTIMENTS = SENTIMENTS;
module.exports = Feedback;
module.exports.SENTIMENTS = SENTIMENTS;
