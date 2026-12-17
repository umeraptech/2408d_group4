const Joi = require('joi');

const updateSettingsSchema = Joi.object({
  property: Joi.object({
    name: Joi.string().trim().max(160).optional(),
    address: Joi.string().trim().allow('').max(300).optional(),
    phone: Joi.string().trim().allow('').max(40).optional(),
    email: Joi.string().trim().allow('').email().optional(),
    starRating: Joi.number().min(1).max(5).optional(),
    currency: Joi.string().trim().max(10).optional(),
    checkInTime: Joi.string().pattern(/^\d{1,2}:\d{2}$/).optional(),
    checkOutTime: Joi.string().pattern(/^\d{1,2}:\d{2}$/).optional(),
  }).unknown(true).optional(),
  taxes: Joi.object({
    roomTaxPct: Joi.number().min(0).max(100).optional(),
    serviceChargePct: Joi.number().min(0).max(100).optional(),
    cityTaxPerNight: Joi.number().min(0).optional(),
  }).unknown(true).optional(),
  policies: Joi.object({
    cancellationHours: Joi.number().min(0).optional(),
    lateCheckoutFee: Joi.number().min(0).optional(),
    noShowFee: Joi.number().min(0).optional(),
    smokingAllowed: Joi.boolean().optional(),
    petsAllowed: Joi.boolean().optional(),
  }).unknown(true).optional(),
  integrations: Joi.object({
    stripe: Joi.object().unknown(true).optional(),
    bookingCom: Joi.object().unknown(true).optional(),
    twilio: Joi.object().unknown(true).optional(),
    mailgun: Joi.object().unknown(true).optional(),
  }).unknown(true).optional(),
  notifications: Joi.object({
    newBookingAlert: Joi.boolean().optional(),
    maintenanceAlert: Joi.boolean().optional(),
    lowRatingAlert: Joi.boolean().optional(),
    dailyReportEmail: Joi.boolean().optional(),
  }).unknown(true).optional(),
}).min(1);

const updateIntegrationSchema = Joi.object({
  connected: Joi.boolean().optional(),
}).unknown(true);

module.exports = { updateSettingsSchema, updateIntegrationSchema };
