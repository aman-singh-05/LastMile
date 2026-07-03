const mongoose = require('mongoose');

const RateCardSchema = new mongoose.Schema({
    orderType: { type: String, enum: ['B2B', 'B2C'], required: true },
    isIntraZone: { type: Boolean, required: true },
    baseWeightKG: { type: Number, required: true, default: 1 },
    baseRate: { type: Number, required: true },
    perKgSurcharge: { type: Number, required: true },
    codSurcharge: { type: Number, required: true, default: 0 }
}, { timestamps: true });

module.exports = mongoose.model('RateCard', RateCardSchema);