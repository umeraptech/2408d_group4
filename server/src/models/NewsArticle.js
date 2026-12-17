const mongoose = require('mongoose');

const NEWS_CATEGORIES = ['Travel', 'Event', 'Spa', 'Restaurant', 'News'];

const newsArticleSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      maxlength: [200, 'Title cannot exceed 200 characters'],
    },
    category: {
      type: String,
      enum: NEWS_CATEGORIES,
      required: [true, 'Category is required'],
      default: 'News',
    },
    excerpt: {
      type: String,
      required: [true, 'Excerpt is required'],
      trim: true,
      maxlength: [500, 'Excerpt cannot exceed 500 characters'],
    },
    content: {
      type: String,
      required: [true, 'Content is required'],
      trim: true,
    },
    image: {
      url: { type: String, default: '' },
      publicId: { type: String, default: '' },
      _id: false,
    },
    date: {
      type: Date,
      default: Date.now,
    },
    isPublished: {
      type: Boolean,
      default: false,
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    isDeleted: {
      type: Boolean,
      default: false,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

newsArticleSchema.index({ isPublished: 1, isDeleted: 1, date: -1 });
newsArticleSchema.index({ category: 1 });

const NewsArticle = mongoose.models.NewsArticle || mongoose.model('NewsArticle', newsArticleSchema);
NewsArticle.NEWS_CATEGORIES = NEWS_CATEGORIES;

module.exports = NewsArticle;
module.exports.NEWS_CATEGORIES = NEWS_CATEGORIES;
