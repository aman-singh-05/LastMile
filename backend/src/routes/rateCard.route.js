const express = require('express');
const router = express.Router();
const { createRateCardController, getAllRateCardsController, updateRateCardController } = require('../controllers/rateCard.controller');
const { authUser, restrictTo } = require('../middlewares/auth.middlewares');

// All rate card routes require authentication
router.use(authUser);

// GET all rate cards — any authenticated user can view
router.get('/', getAllRateCardsController);

// Admin only — create and update rate cards
router.post('/create', restrictTo('admin'), createRateCardController);
router.patch('/:rateCardId', restrictTo('admin'), updateRateCardController);

module.exports = router;
