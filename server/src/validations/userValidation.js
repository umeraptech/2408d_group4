const Joi = require('joi');
const { STAFF_ROLES, USER_STATUSES } = require('../utils/constants');

const passwordRule = Joi.string()
  .min(8)
  .max(128)
  .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/)
  .messages({
    'string.pattern.base':
      'Password must be at least 8 characters and include uppercase, lowercase, a number and a symbol',
    'string.min': 'Password must be at least 8 characters long',
  });

const name = Joi.string().trim().max(50).required();
const email = Joi.string().trim().email().lowercase().required();

const registerSchema = Joi.object({
  firstName: name,
  lastName: name,
  email,
  password: passwordRule.required(),
  phone: Joi.string().trim().max(30).optional(),
  country: Joi.string().trim().max(80).optional(),
  // GDPR: data processing is required for the service; marketing is opt-in.
  dataProcessingConsent: Joi.boolean().valid(true).required(),
  marketingConsent: Joi.boolean().optional(),
});

const loginSchema = Joi.object({
  email,
  password: Joi.string().required(),
});

const verifyEmailSchema = Joi.object({
  email,
  code: Joi.string().trim().required(),
});

const resendVerifySchema = Joi.object({ email });

const forgotPasswordSchema = Joi.object({ email });

const resetPasswordSchema = Joi.object({
  email,
  token: Joi.string().trim().required(),
  newPassword: passwordRule.required(),
});

const changePasswordSchema = Joi.object({
  currentPassword: Joi.string().optional(),
  newPassword: passwordRule.required(),
});

const createStaffSchema = Joi.object({
  firstName: name,
  lastName: name,
  email,
  phone: Joi.string().trim().max(30).optional(),
  staffRole: Joi.string().valid(...STAFF_ROLES).required(),
  password: passwordRule.required(),
});

const updateUserSchema = Joi.object({
  firstName: Joi.string().trim().max(50).optional(),
  lastName: Joi.string().trim().max(50).optional(),
  phone: Joi.string().trim().allow('').max(30).optional(),
  country: Joi.string().trim().allow('').max(80).optional(),
  avatar: Joi.object({
    url: Joi.string().uri().allow('').optional(),
    publicId: Joi.string().allow('').optional(),
  }).optional(),
  preferences: Joi.object({
    preferredRoomType: Joi.string().trim().allow('').optional(),
    bedPreference: Joi.string().trim().allow('').optional(),
    dietary: Joi.string().trim().allow('').optional(),
    floorPreference: Joi.string().trim().allow('').optional(),
    specialRequests: Joi.string().trim().allow('').optional(),
  }).optional(),
  role: Joi.string().valid('admin', 'staff', 'guest').optional(),
  staffRole: Joi.string().valid(...STAFF_ROLES).allow(null).optional(),
  status: Joi.string().valid(...USER_STATUSES).optional(),
  isFeatured: Joi.boolean().optional(),
  membershipTier: Joi.string().valid('silver', 'gold', 'platinum').optional(),
  rewardPoints: Joi.number().integer().min(0).optional(),
}).min(1);

const updateStatusSchema = Joi.object({
  status: Joi.string().valid(...USER_STATUSES).required(),
});

const updateDutySchema = Joi.object({
  isOnDuty: Joi.boolean().optional(),
});

const upgradeMembershipSchema = Joi.object({
  targetTier: Joi.string().valid('silver', 'gold', 'platinum').required(),
  paymentMethod: Joi.string().trim().max(30).optional(),
  transactionId: Joi.string().trim().max(100).optional(),
});

module.exports = {
  passwordRule,
  registerSchema,
  loginSchema,
  verifyEmailSchema,
  resendVerifySchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
  createStaffSchema,
  updateUserSchema,
  updateStatusSchema,
  updateDutySchema,
  upgradeMembershipSchema,
};
