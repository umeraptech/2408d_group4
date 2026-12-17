const Joi = require('joi');
const MaintenanceRequest = require('../models/MaintenanceRequest');

const createMaintenanceSchema = Joi.object({
  room: Joi.string().trim().optional(),
  roomId: Joi.string().trim().optional(),
  area: Joi.string().valid(...MaintenanceRequest.AREAS).optional(),
  issue: Joi.string().trim().min(1).max(500).required(),
  category: Joi.string().valid(...MaintenanceRequest.CATEGORIES).optional(),
  priority: Joi.string().valid(...MaintenanceRequest.PRIORITIES).optional(),
});

const assignMaintenanceSchema = Joi.object({
  assignedTo: Joi.string().trim().required(),
});

const resolveMaintenanceSchema = Joi.object({
  resolutionNotes: Joi.string().trim().allow('').max(2000).optional(),
});

module.exports = { createMaintenanceSchema, assignMaintenanceSchema, resolveMaintenanceSchema };
