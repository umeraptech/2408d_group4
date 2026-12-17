const Setting = require('../models/Setting');
const ApiResponse = require('../utils/ApiResponse');
const { ApiError, asyncHandler } = require('../utils/errors');

const INTEGRATIONS = ['stripe', 'bookingCom', 'twilio', 'mailgun'];

function maskSecrets(settings) {
  const obj = settings.toJSON ? settings.toJSON() : settings;
  const copy = JSON.parse(JSON.stringify(obj));
  const integrations = copy.integrations || {};
  if (integrations.stripe?.apiKey) integrations.stripe.apiKey = '********';
  if (integrations.bookingCom?.apiKey) integrations.bookingCom.apiKey = '********';
  if (integrations.twilio?.token) integrations.twilio.token = '********';
  if (integrations.twilio?.sid) integrations.twilio.sid = '********';
  if (integrations.mailgun?.apiKey) integrations.mailgun.apiKey = '********';
  return copy;
}

const getSettings = asyncHandler(async (req, res) => {
  const settings = await Setting.getDocument();
  return res.status(200).json(ApiResponse.success({ settings: maskSecrets(settings) }, 'Settings retrieved'));
});

const updateSettings = asyncHandler(async (req, res) => {
  const settings = await Setting.getDocument();

  ['property', 'taxes', 'policies', 'integrations', 'notifications'].forEach((section) => {
    if (req.body[section] && typeof req.body[section] === 'object') {
      const merged = { ...(settings[section]?.toObject?.() || settings[section] || {}) };
      Object.entries(req.body[section]).forEach(([key, value]) => {
        if (value && typeof value === 'object' && !Array.isArray(value) && typeof merged[key] === 'object' && merged[key] !== null) {
          merged[key] = { ...merged[key], ...value };
        } else {
          merged[key] = value;
        }
      });
      settings[section] = merged;
    }
  });

  settings.updatedBy = req.user.id;
  await settings.save();

  return res.status(200).json(ApiResponse.success({ settings: maskSecrets(settings) }, 'Settings updated'));
});

const updateIntegration = asyncHandler(async (req, res) => {
  const { name } = req.params;
  if (!INTEGRATIONS.includes(name)) {
    throw new ApiError(400, `Unknown integration: ${name}`);
  }
  const settings = await Setting.getDocument();
  const current = settings.integrations?.[name]?.toObject?.() || settings.integrations?.[name] || {};
  const payload = { ...req.body };

  // Simulated credential verification for integrations when connecting
  if (payload.connected !== false) {
    const mergedCreds = { ...current, ...payload };
    const hasCredential =
      (name === 'stripe' && Boolean(mergedCreds.apiKey)) ||
      (name === 'twilio' && Boolean(mergedCreds.sid || mergedCreds.token)) ||
      (name === 'bookingCom' && Boolean(mergedCreds.hotelId || mergedCreds.apiKey || payload.connected)) ||
      (name === 'mailgun' && Boolean(mergedCreds.domain || mergedCreds.apiKey || payload.connected));
    payload.connected = hasCredential ? true : Boolean(payload.connected);
  }

  settings.integrations = {
    ...(settings.integrations?.toObject?.() || settings.integrations || {}),
    [name]: { ...current, ...payload },
  };
  settings.markModified('integrations');
  settings.updatedBy = req.user.id;
  await settings.save();

  return res.status(200).json(ApiResponse.success({ settings: maskSecrets(settings) }, `Integration ${name} updated`));
});

module.exports = { getSettings, updateSettings, updateIntegration, maskSecrets };
