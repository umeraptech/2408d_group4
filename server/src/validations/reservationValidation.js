const Joi = require('joi');
const { STATUSES, SOURCES } = require('../models/Reservation');

const serviceItem = Joi.object({
  description: Joi.string().trim().max(200).optional(),
  serviceChargeId: Joi.string().trim().optional(),
  quantity: Joi.number().integer().min(1).default(1).optional(),
  unitPrice: Joi.number().min(0).optional(),
}).unknown(true);

const createReservationSchema = Joi.object({
  roomId: Joi.string().trim().optional(),
  room: Joi.string().trim().optional(),
  guestId: Joi.string().trim().optional(),
  checkIn: Joi.date().required(),
  checkOut: Joi.date().required(),
  adults: Joi.number().integer().min(1).max(20).default(1).optional(),
  children: Joi.number().integer().min(0).max(20).default(0).optional(),
  source: Joi.string().valid(...SOURCES).optional(),
  specialRequests: Joi.string().trim().allow('').max(1000).optional(),
  services: Joi.array().items(serviceItem).optional(),
});

const updateReservationSchema = Joi.object({
  roomId: Joi.string().trim().optional(),
  room: Joi.string().trim().optional(),
  checkIn: Joi.date().optional(),
  checkOut: Joi.date().optional(),
  adults: Joi.number().integer().min(1).max(20).optional(),
  children: Joi.number().integer().min(0).max(20).optional(),
  source: Joi.string().valid(...SOURCES).optional(),
  specialRequests: Joi.string().trim().allow('').max(1000).optional(),
  services: Joi.array().items(serviceItem).optional(),
}).min(1);

const cancelReservationSchema = Joi.object({
  reason: Joi.string().trim().allow('').max(500).optional(),
  applyFee: Joi.boolean().optional(),
});

module.exports = { createReservationSchema, updateReservationSchema, cancelReservationSchema };
