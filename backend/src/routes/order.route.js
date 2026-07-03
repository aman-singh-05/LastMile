const express = require('express');
const router = express.Router();
const { 
    estimateChargeController,
    createOrderController, 
    getMyOrdersController,
    getAllOrdersController,
    getAgentOrdersController,
    updateOrderStatusController, 
    assignAgentController,
    rescheduleOrderController,
    getOrderTimelineController
} = require('../controllers/order.controller');
const { authUser, restrictTo } = require('../middlewares/auth.middlewares');

// All order routes require authentication
router.use(authUser);

// Price estimate — any authenticated user (customer checks price before placing)
router.post('/estimate', estimateChargeController);

// Customer routes
router.post('/create', createOrderController);
router.get('/my-orders', getMyOrdersController);

// Agent routes
router.get('/agent-orders', restrictTo('agent', 'admin'), getAgentOrdersController);

// Admin routes
router.get('/all', restrictTo('admin'), getAllOrdersController);
router.post('/:orderId/assign', restrictTo('admin'), assignAgentController);

// Shared routes (with role-based access inside controller)
router.get('/:orderId/timeline', getOrderTimelineController);
router.patch('/:orderId/status', restrictTo('agent', 'admin'), updateOrderStatusController);
router.post('/:orderId/reschedule', rescheduleOrderController);

module.exports = router;
