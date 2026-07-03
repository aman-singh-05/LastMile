const rateCardModel = require('../models/rateCard.model');

/**
 * @name createRateCardController
 * @desc Admin configures a billing rate card for a specific order type and zone scope
 * @access Private (admin only — enforced in route)
 */
async function createRateCardController(req, res) {
    const { orderType, isIntraZone, baseWeightKG, baseRate, perKgSurcharge, codSurcharge } = req.body;
    if (!orderType || isIntraZone === undefined || !baseRate || !perKgSurcharge) {
        return res.status(400).json({ message: "Please provide all required rate card specifications" });
    }
    try {
        const isRateCardAlreadyExists = await rateCardModel.findOne({ orderType, isIntraZone });
        if (isRateCardAlreadyExists) {
            return res.status(400).json({ message: "A rate card for this order type and zone scope already exists" });
        }
        const rateCard = await rateCardModel.create({ orderType, isIntraZone, baseWeightKG, baseRate, perKgSurcharge, codSurcharge });
        res.status(201).json({ message: "Dynamic billing metrics stored safely", rateCard });
    } catch (err) {
        res.status(500).json({ message: "Server error", error: err.message });
    }
}

/**
 * @name getAllRateCardsController
 * @desc Returns all configured rate cards
 * @access Private (any authenticated user)
 */
async function getAllRateCardsController(req, res) {
    try {
        const rateCards = await rateCardModel.find({}).sort({ orderType: 1, isIntraZone: -1 });
        res.status(200).json({ rateCards });
    } catch (err) {
        res.status(500).json({ message: "Server error", error: err.message });
    }
}

/**
 * @name updateRateCardController
 * @desc Admin updates pricing values for an existing rate card
 * @access Private (admin only — enforced in route)
 */
async function updateRateCardController(req, res) {
    const { rateCardId } = req.params;
    const updates = req.body;

    // Prevent changing the key identifiers
    delete updates.orderType;
    delete updates.isIntraZone;

    try {
        const rateCard = await rateCardModel.findByIdAndUpdate(rateCardId, updates, { new: true });
        if (!rateCard) return res.status(404).json({ message: "Rate card not found" });
        res.status(200).json({ message: "Rate card updated successfully", rateCard });
    } catch (err) {
        res.status(500).json({ message: "Server error", error: err.message });
    }
}

module.exports = { createRateCardController, getAllRateCardsController, updateRateCardController };
