const ServiceCharge = require('../models/ServiceCharge');
const ApiResponse = require('../utils/ApiResponse');
const { ApiError, asyncHandler } = require('../utils/errors');

const listServiceCharges = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.isActive !== undefined) filter.isActive = req.query.isActive === 'true';
  const charges = await ServiceCharge.find(filter).sort('name');
  return res.status(200).json(ApiResponse.success({ serviceCharges: charges }, 'Service charges retrieved'));
});

const createServiceCharge = asyncHandler(async (req, res) => {
  const charge = await ServiceCharge.create(req.body);
  return res.status(201).json(ApiResponse.success({ serviceCharge: charge }, 'Service charge created', 201));
});

const updateServiceCharge = asyncHandler(async (req, res) => {
  const charge = await ServiceCharge.findById(req.params.id);
  if (!charge) throw new ApiError(404, 'Service charge not found');
  Object.assign(charge, req.body);
  await charge.save();
  return res.status(200).json(ApiResponse.success({ serviceCharge: charge }, 'Service charge updated'));
});

const deleteServiceCharge = asyncHandler(async (req, res) => {
  const charge = await ServiceCharge.findById(req.params.id);
  if (!charge) throw new ApiError(404, 'Service charge not found');
  charge.isActive = false;
  await charge.save();
  return res.status(200).json(ApiResponse.success({ serviceCharge: charge }, 'Service charge deactivated'));
});

module.exports = { listServiceCharges, createServiceCharge, updateServiceCharge, deleteServiceCharge };
