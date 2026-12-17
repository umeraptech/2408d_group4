const Joi = require('joi');
const { LINE_CATEGORIES, PAYMENT_METHODS } = require('../models/Invoice');

const createInvoiceSchema = Joi.object({
  reservationId: Joi.string().trim().required(),
});

const addLineItemSchema = Joi.object({
  serviceChargeId: Joi.string().trim().optional(),
  description: Joi.string().trim().max(200).optional(),
  category: Joi.string().valid(...LINE_CATEGORIES).optional(),
  quantity: Joi.number().integer().min(1).default(1).optional(),
  unitPrice: Joi.number().min(0).optional(),
});

const updateLineItemSchema = Joi.object({
  description: Joi.string().trim().max(200).optional(),
  category: Joi.string().valid(...LINE_CATEGORIES).optional(),
  quantity: Joi.number().integer().min(1).optional(),
  unitPrice: Joi.number().min(0).optional(),
}).min(1);

const recordPaymentSchema = Joi.object({
  amount: Joi.number().positive().required(),
  method: Joi.string().valid(...PAYMENT_METHODS).default('card').optional(),
  transactionId: Joi.string().trim().allow('').max(120).optional(),
});

module.exports = {
  createInvoiceSchema,
  addLineItemSchema,
  updateLineItemSchema,
  recordPaymentSchema,
};
