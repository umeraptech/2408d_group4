const Joi = require('joi');

const rating = Joi.number().integer().min(1).max(5);

const createFeedbackSchema = Joi.object({
  reservationId: Joi.string().trim().required(),
  ratings: Joi.object({
    overall: rating.required(),
    cleanliness: rating.optional(),
    staff: rating.optional(),
    food: rating.optional(),
    value: rating.optional(),
    location: rating.optional(),
  }).required(),
  comment: Joi.string().trim().allow('').max(2000).optional(),
  wouldRecommend: Joi.boolean().optional(),
});

const replyFeedbackSchema = Joi.object({
  text: Joi.string().trim().min(1).max(2000).required(),
});

module.exports = { createFeedbackSchema, replyFeedbackSchema };
