const Joi = require('joi');

const createServiceChargeSchema = Joi.object({
  name: Joi.string().trim().max(80).required(),
  category: Joi.string().trim().max(50).optional(),
  price: Joi.number().min(0).required(),
  isTaxable: Joi.boolean().optional(),
  isActive: Joi.boolean().optional(),
});

const updateServiceChargeSchema = Joi.object({
  name: Joi.string().trim().max(80).optional(),
  category: Joi.string().trim().max(50).optional(),
  price: Joi.number().min(0).optional(),
  isTaxable: Joi.boolean().optional(),
  isActive: Joi.boolean().optional(),
}).min(1);

module.exports = { createServiceChargeSchema, updateServiceChargeSchema };
