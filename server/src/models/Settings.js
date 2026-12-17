const Setting = require('./Setting');

Setting.getSettings = async function getSettingsFlat() {
  const doc = await Setting.getDocument();
  return {
    taxRate: doc.taxes?.roomTaxPct ?? 12,
    serviceChargeRate: doc.taxes?.serviceChargePct ?? 5,
    cityTaxPerNight: doc.taxes?.cityTaxPerNight ?? 3,
    currency: doc.property?.currency || 'USD',
    cancellationCutoffHours: doc.policies?.cancellationHours ?? 48,
    raw: doc,
  };
};

module.exports = Setting;
