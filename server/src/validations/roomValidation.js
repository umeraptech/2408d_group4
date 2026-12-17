const Joi = require('joi');
const { ROOM_STATUSES } = require('../models/Room');

const roomStatus = Joi.string().valid(...ROOM_STATUSES);

const createRoomTypeSchema = Joi.object({
  name: Joi.string().trim().max(80).required(),
  category: Joi.string().trim().max(50).optional(),
  description: Joi.string().trim().allow('').optional(),
  basePrice: Joi.number().min(0).required(),
  capacity: Joi.number().integer().min(1).optional(),
  bedConfiguration: Joi.string().trim().allow('').optional(),
  size: Joi.number().min(0).optional(),
  amenities: Joi.alternatives()
    .try(Joi.array().items(Joi.string().trim()), Joi.string().trim())
    .optional(),
  caption: Joi.string().trim().allow('').optional(),
  isActive: Joi.boolean().optional(),
});

const createRoomSchema = Joi.object({
  roomNumber: Joi.string().trim().max(20).required(),
  roomType: Joi.string().trim().required(),
  floor: Joi.number().integer().required(),
  status: roomStatus.optional(),
  notes: Joi.string().trim().allow('').optional(),
  caption: Joi.string().trim().allow('').max(200).optional(),
});

const updateRoomSchema = Joi.object({
  roomNumber: Joi.string().trim().max(20).optional(),
  roomType: Joi.string().trim().optional(),
  floor: Joi.number().integer().optional(),
  status: roomStatus.optional(),
  notes: Joi.string().trim().allow('').optional(),
  caption: Joi.string().trim().allow('').max(200).optional(),
  isActive: Joi.boolean().optional(),
}).min(1);

const updateRoomTypeSchema = Joi.object({
  name: Joi.string().trim().max(80).optional(),
  category: Joi.string().trim().max(50).allow('').optional(),
  description: Joi.string().trim().allow('').optional(),
  basePrice: Joi.number().min(0).optional(),
  capacity: Joi.number().integer().min(1).optional(),
  bedConfiguration: Joi.string().trim().allow('').optional(),
  size: Joi.number().min(0).optional(),
  amenities: Joi.alternatives()
    .try(Joi.array().items(Joi.string().trim()), Joi.string())
    .optional(),
  isActive: Joi.boolean().optional(),
  caption: Joi.string().trim().allow('').max(200).optional(),
});

const updateRoomStatusSchema = Joi.object({
  status: roomStatus.required(),
});

module.exports = {
  createRoomTypeSchema,
  updateRoomTypeSchema,
  createRoomSchema,
  updateRoomSchema,
  updateRoomStatusSchema,
};
