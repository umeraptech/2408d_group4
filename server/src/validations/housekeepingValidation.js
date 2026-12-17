const Joi = require('joi');
const HousekeepingTask = require('../models/HousekeepingTask');

const createTaskSchema = Joi.object({
  taskType: Joi.string().valid(...HousekeepingTask.TASK_TYPES).required(),
  room: Joi.string().trim().required(),
  roomId: Joi.string().trim().optional(),
  assignedTo: Joi.string().trim().allow(null, '').optional(),
  priority: Joi.string().valid(...HousekeepingTask.PRIORITIES).optional(),
  notes: Joi.string().trim().allow('').max(1000).optional(),
  status: Joi.string().valid(...HousekeepingTask.STATUSES).optional(),
});

const assignTaskSchema = Joi.object({
  assignedTo: Joi.string().trim().required(),
});

const completeTaskSchema = Joi.object({
  notes: Joi.string().trim().allow('').max(1000).optional(),
  reportedIssues: Joi.array().items(Joi.string().trim().min(1).max(500)).optional(),
});

module.exports = { createTaskSchema, assignTaskSchema, completeTaskSchema };
