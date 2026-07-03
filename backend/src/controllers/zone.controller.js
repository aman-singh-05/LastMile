const zoneModel = require('../models/zone.model');

/**
 * @name createZoneController
 * @desc Admin creates a named zone mapped to an array of pincodes
 * @access Private (admin only — enforced in route)
 */
async function createZoneController(req, res) {
    const { zoneName, pincodes } = req.body;
    if (!zoneName || !pincodes || !Array.isArray(pincodes) || pincodes.length === 0) {
        return res.status(400).json({ message: "Please provide zoneName and a non-empty array of pincodes" });
    }
    try {
        const isZoneAlreadyExists = await zoneModel.findOne({ zoneName });
        if (isZoneAlreadyExists) {
            return res.status(400).json({ message: "Zone with this name already exists" });
        }
        const zone = await zoneModel.create({ zoneName, pincodes });
        res.status(201).json({ message: "Zone configuration synchronized", zone });
    } catch (err) {
        res.status(500).json({ message: "Server error", error: err.message });
    }
}

/**
 * @name getAllZonesController
 * @desc Returns all configured zones
 * @access Private (any authenticated user)
 */
async function getAllZonesController(req, res) {
    try {
        const zones = await zoneModel.find({}).sort({ zoneName: 1 });
        res.status(200).json({ zones });
    } catch (err) {
        res.status(500).json({ message: "Server error", error: err.message });
    }
}

/**
 * @name updateZoneController
 * @desc Admin updates pincodes for an existing zone
 * @access Private (admin only — enforced in route)
 */
async function updateZoneController(req, res) {
    const { zoneId } = req.params;
    const { pincodes } = req.body;

    if (!pincodes || !Array.isArray(pincodes) || pincodes.length === 0) {
        return res.status(400).json({ message: "Please provide a non-empty array of pincodes" });
    }
    try {
        const zone = await zoneModel.findByIdAndUpdate(zoneId, { pincodes }, { new: true });
        if (!zone) return res.status(404).json({ message: "Zone not found" });
        res.status(200).json({ message: "Zone pincodes updated", zone });
    } catch (err) {
        res.status(500).json({ message: "Server error", error: err.message });
    }
}

module.exports = { createZoneController, getAllZonesController, updateZoneController };
