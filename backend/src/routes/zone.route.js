const express = require('express');
const router = express.Router();
const { createZoneController, getAllZonesController, updateZoneController } = require('../controllers/zone.controller');
const { authUser, restrictTo } = require('../middlewares/auth.middlewares');

// All zone routes require authentication
router.use(authUser);

// GET all zones — any authenticated user can view
router.get('/', getAllZonesController);

// Admin only — create and update zones
router.post('/create', restrictTo('admin'), createZoneController);
router.patch('/:zoneId', restrictTo('admin'), updateZoneController);

module.exports = router;
