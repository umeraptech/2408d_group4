const mongoose = require('mongoose');
const NewsArticle = require('../models/NewsArticle');
const ApiResponse = require('../utils/ApiResponse');
const { ApiError, asyncHandler } = require('../utils/errors');
const { uploadToCloudinary, deleteFromCloudinary } = require('../services/uploadService');

function parsePagination(query) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 12));
  return { page, limit };
}

function isAdminOrManager(user) {
  if (!user) return false;
  return user.role === 'admin' || (user.role === 'staff' && user.staffRole === 'manager');
}

function parseBool(value, fallback = false) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    if (value.toLowerCase() === 'true' || value === '1' || value === 'on') return true;
    if (value.toLowerCase() === 'false' || value === '0' || value === '') return false;
  }
  return fallback;
}

const listPublished = asyncHandler(async (req, res) => {
  const { page, limit } = parsePagination(req.query);
  const filter = { isDeleted: { $ne: true } };

  const includeAll = req.query.all === 'true' && isAdminOrManager(req.user);
  if (!includeAll) {
    filter.isPublished = true;
  }
  if (req.query.category) {
    filter.category = req.query.category;
  }

  const [articles, total] = await Promise.all([
    NewsArticle.find(filter)
      .populate('author', 'firstName lastName')
      .sort({ date: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    NewsArticle.countDocuments(filter),
  ]);

  return res.status(200).json(
    ApiResponse.success(
      { articles, pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
      'News articles retrieved'
    )
  );
});

const listAllAdmin = asyncHandler(async (req, res) => {
  const { page, limit } = parsePagination(req.query);
  const filter = { isDeleted: { $ne: true } };
  if (req.query.category) filter.category = req.query.category;

  const [articles, total] = await Promise.all([
    NewsArticle.find(filter)
      .populate('author', 'firstName lastName')
      .sort({ date: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    NewsArticle.countDocuments(filter),
  ]);

  return res.status(200).json(
    ApiResponse.success(
      { articles, pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
      'All news articles retrieved'
    )
  );
});

const getById = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    throw new ApiError(404, 'Article not found');
  }
  const article = await NewsArticle.findOne({
    _id: req.params.id,
    isDeleted: { $ne: true },
  }).populate('author', 'firstName lastName');

  if (!article) {
    throw new ApiError(404, 'Article not found');
  }
  if (!article.isPublished && !isAdminOrManager(req.user)) {
    throw new ApiError(404, 'Article not found');
  }

  return res.status(200).json(ApiResponse.success({ article }, 'Article retrieved'));
});

const create = asyncHandler(async (req, res) => {
  const { title, category, excerpt, content, date, isPublished } = req.body;

  if (!title || !excerpt || !content) {
    throw new ApiError(400, 'Title, excerpt, and content are required');
  }

  let image = { url: '', publicId: '' };
  if (req.file) {
    const uploaded = await uploadToCloudinary(req.file, 'news');
    image = { url: uploaded.url, publicId: uploaded.publicId };
  }

  const article = await NewsArticle.create({
    title: String(title).trim(),
    category: category || 'News',
    excerpt: String(excerpt).trim(),
    content: String(content).trim(),
    image,
    date: date ? new Date(date) : new Date(),
    isPublished: parseBool(isPublished, false),
    author: req.user.id,
  });

  const populated = await NewsArticle.findById(article._id).populate('author', 'firstName lastName');
  return res.status(201).json(ApiResponse.success({ article: populated }, 'Article created', 201));
});

const update = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    throw new ApiError(404, 'Article not found');
  }
  const article = await NewsArticle.findOne({ _id: req.params.id, isDeleted: { $ne: true } });
  if (!article) {
    throw new ApiError(404, 'Article not found');
  }

  const { title, category, excerpt, content, date, isPublished } = req.body;
  if (title !== undefined) article.title = String(title).trim();
  if (category !== undefined) article.category = category;
  if (excerpt !== undefined) article.excerpt = String(excerpt).trim();
  if (content !== undefined) article.content = String(content).trim();
  if (date !== undefined && date !== '') article.date = new Date(date);
  if (isPublished !== undefined) article.isPublished = parseBool(isPublished, article.isPublished);

  if (req.file) {
    if (article.image?.publicId) {
      await deleteFromCloudinary(article.image.publicId).catch(() => {});
    }
    const uploaded = await uploadToCloudinary(req.file, 'news');
    article.image = { url: uploaded.url, publicId: uploaded.publicId };
  }

  await article.save();
  const populated = await NewsArticle.findById(article._id).populate('author', 'firstName lastName');
  return res.status(200).json(ApiResponse.success({ article: populated }, 'Article updated'));
});

const remove = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    throw new ApiError(404, 'Article not found');
  }
  const article = await NewsArticle.findOne({ _id: req.params.id, isDeleted: { $ne: true } });
  if (!article) {
    throw new ApiError(404, 'Article not found');
  }

  article.isDeleted = true;
  article.deletedAt = new Date();
  await article.save();

  return res.status(200).json(ApiResponse.success({ article }, 'Article deleted'));
});

module.exports = {
  listPublished,
  listAllAdmin,
  getById,
  create,
  update,
  delete: remove,
};
