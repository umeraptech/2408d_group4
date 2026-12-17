const Joi = require('joi');
const { SERVICE_TYPES, STATUSES } = require('../models/ServiceRequest');

const createServiceRequestSchema = Joi.object({
  reservationId: Joi.string().trim().optional(),
  roomId: Joi.string().trim().optional(),
  serviceType: Joi.string().valid(...SERVICE_TYPES).required(),
  details: Joi.string().trim().allow('').max(1000).optional(),
  requestedFor: Joi.date().optional(),
});

const updateServiceRequestStatusSchema = Joi.object({
  status: Joi.string().valid(...STATUSES).required(),
});

const assignServiceRequestSchema = Joi.object({
  assignedTo: Joi.string().trim().required(),
});

module.exports = {
  createServiceRequestSchema,
  updateServiceRequestStatusSchema,
  assignServiceRequestSchema,
};
