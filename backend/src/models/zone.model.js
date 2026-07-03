const mongoose = require('mongoose');

const ZoneSchema = new mongoose.Schema({
    zoneName: { type: String, required: true, unique: true },
    pincodes: [{ type: String, required: true }]
}, { timestamps: true });

module.exports = mongoose.model('Zone', ZoneSchema);