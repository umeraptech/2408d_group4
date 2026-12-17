const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const ROLES = ['admin', 'staff', 'guest'];
const STAFF_ROLES = ['manager', 'receptionist', 'housekeeping', 'maintenance'];
const STATUSES = ['active', 'inactive', 'suspended'];
const MEMBERSHIP_TIERS = ['silver', 'gold', 'platinum'];

const EMAIL_RE = /^\S+@\S+\.\S+$/;

function stripSensitive(doc, ret) {
  delete ret.password;
  delete ret.__v;
  delete ret.emailVerifyCode;
  delete ret.emailVerifyExpires;
  delete ret.resetPasswordToken;
  delete ret.resetPasswordExpires;
  return ret;
}

const userSchema = new mongoose.Schema(
  {
    firstName: { type: String, required: [true, 'First name is required'], trim: true, maxlength: 50 },
    lastName: { type: String, required: [true, 'Last name is required'], trim: true, maxlength: 50 },
    email: {
      type: String,
      required: [true, 'Email is required'],
      lowercase: true,
      trim: true,
      match: [EMAIL_RE, 'Please provide a valid email'],
    },
    password: { type: String, select: false, default: null },
    role: { type: String, enum: ROLES, required: true },
    staffRole: {
      type: String,
      enum: STAFF_ROLES,
      default: null,
      required: function requiredStaffRole() {
        return this.role === 'staff';
      },
    },
    googleId: { type: String },
    phone: { type: String, trim: true },
    country: { type: String, trim: true },
    avatar: {
      url: { type: String, default: '' },
      publicId: { type: String, default: '' },
    },
    isEmailVerified: { type: Boolean, default: false },
    emailVerifyCode: { type: String, select: false },
    emailVerifyExpires: { type: Date, select: false },
    isOnDuty: { type: Boolean, default: false },
    isFeatured: { type: Boolean, default: false },
    status: { type: String, enum: STATUSES, default: 'active' },
    preferences: {
      preferredRoomType: { type: String, default: '' },
      bedPreference: { type: String, default: '' },
      dietary: { type: String, default: '' },
      floorPreference: { type: String, default: '' },
      specialRequests: { type: String, default: '' },
    },
    consent: {
      marketing: { type: Boolean, default: false },
      dataProcessing: { type: Boolean, default: true }, // required to use the service
      consentGivenAt: { type: Date, default: null },
      consentVersion: { type: String, default: '1.0' },
    },
    membershipTier: { type: String, enum: MEMBERSHIP_TIERS, default: 'silver' },
    rewardPoints: { type: Number, default: 0 },
    passwordChangedAt: { type: Date },
    resetPasswordToken: { type: String, select: false },
    resetPasswordExpires: { type: Date, select: false },
    lastLoginAt: { type: Date },
    tokenVersion: { type: Number, default: 0 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  {
    timestamps: true,
    toJSON: { transform: stripSensitive },
    toObject: { transform: stripSensitive },
  }
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ googleId: 1 }, { unique: true, sparse: true });
userSchema.index({ role: 1, staffRole: 1 });

userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password') || !this.password) return;
  this.password = await bcrypt.hash(this.password, 12);
});

userSchema.pre('save', function stampPasswordChanged() {
  if (this.isModified('password') && !this.isNew && this.password) {
    this.passwordChangedAt = new Date();
  }
});

userSchema.methods.comparePassword = async function comparePassword(candidate) {
  if (!this.password) return false;
  return bcrypt.compare(candidate, this.password);
};

userSchema.methods.generateEmailVerifyCode = function generateEmailVerifyCode() {
  const code = String(crypto.randomInt(100000, 1000000));
  this.emailVerifyCode = crypto.createHash('sha256').update(code).digest('hex');
  this.emailVerifyExpires = new Date(Date.now() + 10 * 60 * 1000);
  return code;
};

userSchema.statics.getAdmin = function getAdmin() {
  return this.findOne({ role: 'admin' });
};

const User = mongoose.models.User || mongoose.model('User', userSchema);

module.exports = User;
module.exports.ROLES = ROLES;
module.exports.STAFF_ROLES = STAFF_ROLES;
module.exports.STATUSES = STATUSES;
