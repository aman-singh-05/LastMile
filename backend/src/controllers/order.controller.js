const orderModel = require('../models/order.model');
const zoneModel = require('../models/zone.model');
const rateCardModel = require('../models/rateCard.model');
const userModel = require('../models/user.model');
const { sendStatusUpdateEmail } = require('../services/email.service');

// ─────────────────────────────────────────────────────────────
// HELPER: Compute pricing from inputs (shared by estimate + create)
// ─────────────────────────────────────────────────────────────
async function computeOrderPricing({ pickupPincode, dropPincode, length, width, height, actualWeight, orderType, paymentType }) {
    const volumetricWeight = (length * width * height) / 5000;
    const chargeableWeight = Math.max(actualWeight, volumetricWeight);

    const pickupZone = await zoneModel.findOne({ pincodes: pickupPincode });
    const dropZone = await zoneModel.findOne({ pincodes: dropPincode });

    if (!pickupZone || !dropZone) {
        return { error: 'Serviceability Error: Selected region zones are outside bounds' };
    }

    const isIntraZone = pickupZone._id.toString() === dropZone._id.toString();

    const rateCard = await rateCardModel.findOne({ orderType, isIntraZone });
    if (!rateCard) {
        return { error: 'Billing error: No applicable rate matrix configurations mapped out' };
    }

    let totalCharge = rateCard.baseRate;
    if (chargeableWeight > rateCard.baseWeightKG) {
        const extraWeight = chargeableWeight - rateCard.baseWeightKG;
        totalCharge += Math.ceil(extraWeight) * rateCard.perKgSurcharge;
    }
    if (paymentType === 'COD') {
        totalCharge += rateCard.codSurcharge;
    }

    return { volumetricWeight, chargeableWeight, isIntraZone, pickupZone, dropZone, rateCard, totalCharge };
}

// ─────────────────────────────────────────────────────────────
// @name estimateChargeController
// @desc Price preview before customer confirms order placement
// @access Private (any authenticated user)
// ─────────────────────────────────────────────────────────────
async function estimateChargeController(req, res) {
    const { pickupPincode, dropPincode, length, width, height, actualWeight, orderType, paymentType } = req.body;

    if (!pickupPincode || !dropPincode || !actualWeight || !orderType || !paymentType || !length || !width || !height) {
        return res.status(400).json({ message: "Missing required fields for price estimation" });
    }

    try {
        const result = await computeOrderPricing({ pickupPincode, dropPincode, length, width, height, actualWeight, orderType, paymentType });
        if (result.error) return res.status(404).json({ message: result.error });

        res.status(200).json({
            message: "Price estimate calculated successfully",
            estimate: {
                actualWeight,
                volumetricWeight: parseFloat(result.volumetricWeight.toFixed(2)),
                chargeableWeight: parseFloat(result.chargeableWeight.toFixed(2)),
                isIntraZone: result.isIntraZone,
                pickupZone: result.pickupZone.zoneName,
                dropZone: result.dropZone.zoneName,
                baseRate: result.rateCard.baseRate,
                perKgSurcharge: result.rateCard.perKgSurcharge,
                codSurcharge: paymentType === 'COD' ? result.rateCard.codSurcharge : 0,
                totalCharge: parseFloat(result.totalCharge.toFixed(2))
            }
        });
    } catch (err) {
        res.status(500).json({ message: "Server error", error: err.message });
    }
}

// ─────────────────────────────────────────────────────────────
// @name createOrderController
// @desc Core Price Engine + Dynamic Area Assessment matching system execution
// @access Private (customer places own order; admin can place on behalf of customer)
// ─────────────────────────────────────────────────────────────
async function createOrderController(req, res) {
    const { customerId, pickupAddress, pickupPincode, dropAddress, dropPincode, length, width, height, actualWeight, orderType, paymentType } = req.body;

    if (!pickupAddress || !pickupPincode || !dropAddress || !dropPincode || !length || !width || !height || !actualWeight || !orderType || !paymentType) {
        return res.status(400).json({ message: "Missing vital transactional parameters to evaluate shipping metrics" });
    }

    try {
        const pricing = await computeOrderPricing({ pickupPincode, dropPincode, length, width, height, actualWeight, orderType, paymentType });
        if (pricing.error) return res.status(404).json({ message: pricing.error });

        // Admin can create an order on behalf of a customer by passing customerId
        const mappedCustomer = req.user.role === 'admin' && customerId ? customerId : req.user._id;

        const order = await orderModel.create({
            customer: mappedCustomer,
            pickupAddress,
            pickupPincode,
            dropAddress,
            dropPincode,
            dimensions: { length, width, height },
            actualWeight,
            chargeableWeight: pricing.chargeableWeight,
            orderType,
            paymentType,
            totalCharge: pricing.totalCharge,
            pickupZoneId: pricing.pickupZone._id,
            dropZoneId: pricing.dropZone._id,
            status: 'Placed',
            trackingHistory: [{ status: 'Placed', actor: req.user._id, note: 'Order successfully placed' }]
        });

        // Send placement confirmation email to customer
        const customer = await userModel.findById(mappedCustomer).select('email username');
        if (customer) {
            await sendStatusUpdateEmail(customer.email, customer.username, order._id, 'Placed', 'Your order has been received and is being processed.');
        }

        res.status(201).json({ message: "Order processed successfully", order });
    } catch (err) {
        res.status(500).json({ message: "Server error", error: err.message });
    }
}

// ─────────────────────────────────────────────────────────────
// @name getMyOrdersController
// @desc Fetch all delivery packages booked by the currently logged-in customer
// @access Private (customer)
// ─────────────────────────────────────────────────────────────
async function getMyOrdersController(req, res) {
    try {
        const orders = await orderModel
            .find({ customer: req.user._id })
            .populate('agent', 'username email')
            .sort({ createdAt: -1 });

        res.status(200).json({
            message: "User orders retrieved successfully",
            count: orders.length,
            orders
        });
    } catch (err) {
        res.status(500).json({ message: "Server error", error: err.message });
    }
}

// ─────────────────────────────────────────────────────────────
// @name getAllOrdersController
// @desc Admin view: fetch all orders with optional filters
// @query status, zoneId, agentId, page, limit
// @access Private (admin only)
// ─────────────────────────────────────────────────────────────
async function getAllOrdersController(req, res) {
    try {
        const { status, zoneId, agentId, page = 1, limit = 20 } = req.query;
        const filter = {};

        if (status) filter.status = status;
        if (agentId) filter.agent = agentId;
        if (zoneId) {
            // Filter by pickup or drop zone
            filter.$or = [{ pickupZoneId: zoneId }, { dropZoneId: zoneId }];
        }

        const skip = (parseInt(page) - 1) * parseInt(limit);
        const total = await orderModel.countDocuments(filter);

        const orders = await orderModel
            .find(filter)
            .populate('customer', 'username email')
            .populate('agent', 'username email')
            .populate('pickupZoneId', 'zoneName')
            .populate('dropZoneId', 'zoneName')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(parseInt(limit));

        res.status(200).json({
            message: "Orders retrieved successfully",
            total,
            page: parseInt(page),
            pages: Math.ceil(total / parseInt(limit)),
            orders
        });
    } catch (err) {
        res.status(500).json({ message: "Server error", error: err.message });
    }
}

// ─────────────────────────────────────────────────────────────
// @name getAgentOrdersController
// @desc Fetch all orders assigned to the logged-in delivery agent
// @access Private (agent)
// ─────────────────────────────────────────────────────────────
async function getAgentOrdersController(req, res) {
    try {
        const orders = await orderModel
            .find({ agent: req.user._id })
            .populate('customer', 'username email')
            .sort({ createdAt: -1 });

        res.status(200).json({
            message: "Agent orders retrieved successfully",
            count: orders.length,
            orders
        });
    } catch (err) {
        res.status(500).json({ message: "Server error", error: err.message });
    }
}

// ─────────────────────────────────────────────────────────────
// @name updateOrderStatusController
// @desc Event loop state machine with immutable auditing arrays mapping updates
// @access Private (agent updates own assigned orders; admin can override any)
// ─────────────────────────────────────────────────────────────
async function updateOrderStatusController(req, res) {
    const { orderId } = req.params;
    const { status, note } = req.body;

    const validStatuses = ['Placed', 'Assigned', 'Picked Up', 'In Transit', 'Out for Delivery', 'Delivered', 'Failed', 'Rescheduled'];
    if (!status || !validStatuses.includes(status)) {
        return res.status(400).json({ message: `Invalid status. Must be one of: ${validStatuses.join(', ')}` });
    }

    try {
        const order = await orderModel.findById(orderId).populate('customer', 'email username');
        if (!order) {
            return res.status(404).json({ message: "Target delivery record was not resolved" });
        }

        // Agents can only update orders assigned to them
        if (req.user.role === 'agent' && order.agent?.toString() !== req.user._id.toString()) {
            return res.status(403).json({ message: "Access forbidden: Execution assignment assigned elsewhere" });
        }

        order.status = status;
        order.trackingHistory.push({ status, actor: req.user._id, note: note || '' });

        // On failed delivery — unassign agent and log notification
        if (status === 'Failed') {
            order.agent = null;
            console.log(`[Notification] Delivery failed for order ${order._id} — customer ${order.customer._id} notified`);
        }

        await order.save();

        // Fire email notification to customer on every status change
        if (order.customer && order.customer.email) {
            await sendStatusUpdateEmail(order.customer.email, order.customer.username, order._id, status, note || '');
        }

        res.status(200).json({ message: `Tracking status securely adjusted to: ${status}`, order });
    } catch (err) {
        res.status(500).json({ message: "Server error", error: err.message });
    }
}

// ─────────────────────────────────────────────────────────────
// @name assignAgentController
// @desc Handle dynamic dispatch matching — manual or auto-assign by zone
// @access Private (admin only)
// ─────────────────────────────────────────────────────────────
async function assignAgentController(req, res) {
    const { orderId } = req.params;
    const { agentId, autoAssign } = req.body;

    try {
        const order = await orderModel.findById(orderId).populate('customer', 'email username');
        if (!order) {
            return res.status(404).json({ message: "Order element missing from dispatch indexing" });
        }

        let assignedAgentId = agentId;

        if (autoAssign) {
            // Auto-assign: find an agent whose assignedZone matches the pickup zone
            const matchingAgent = await userModel.findOne({ role: 'agent', assignedZone: order.pickupZoneId });
            if (!matchingAgent) {
                return res.status(404).json({ message: "Automated routing failed: No territory agent actively checking in within zone bounds" });
            }
            assignedAgentId = matchingAgent._id;
        }

        if (!assignedAgentId) {
            return res.status(400).json({ message: "Provide agentId or set autoAssign to true" });
        }

        // Validate the agent exists and has the correct role
        const agent = await userModel.findById(assignedAgentId).select('username email role');
        if (!agent || agent.role !== 'agent') {
            return res.status(400).json({ message: "Invalid agent: user not found or not an agent role" });
        }

        order.agent = assignedAgentId;
        order.status = 'Assigned';
        order.trackingHistory.push({ status: 'Assigned', actor: req.user._id, note: `Assigned to agent: ${agent.username}` });

        await order.save();

        // Notify customer of assignment
        if (order.customer && order.customer.email) {
            await sendStatusUpdateEmail(order.customer.email, order.customer.username, order._id, 'Assigned', `Your order has been assigned to delivery agent ${agent.username}.`);
        }

        res.status(200).json({ message: "Agent successfully deployed to task pipeline", order });
    } catch (err) {
        res.status(500).json({ message: "Server error", error: err.message });
    }
}

// ─────────────────────────────────────────────────────────────
// @name rescheduleOrderController
// @desc Customer reschedules a failed delivery with a new date; agent is reassigned
// @access Private (customer who owns the order, or admin)
// ─────────────────────────────────────────────────────────────
async function rescheduleOrderController(req, res) {
    const { orderId } = req.params;
    const { rescheduledDate } = req.body;

    if (!rescheduledDate) {
        return res.status(400).json({ message: "Please provide a rescheduledDate" });
    }

    try {
        const order = await orderModel.findById(orderId).populate('customer', 'email username');
        if (!order) {
            return res.status(404).json({ message: "Order not found" });
        }

        // Only the owning customer or admin can reschedule
        if (req.user.role === 'customer' && order.customer._id.toString() !== req.user._id.toString()) {
            return res.status(403).json({ message: "Access forbidden: Not your order" });
        }

        // Can only reschedule a Failed order
        if (order.status !== 'Failed') {
            return res.status(400).json({ message: "Only orders with Failed status can be rescheduled" });
        }

        const parsedDate = new Date(rescheduledDate);
        if (isNaN(parsedDate.getTime()) || parsedDate <= new Date()) {
            return res.status(400).json({ message: "rescheduledDate must be a valid future date" });
        }

        order.status = 'Rescheduled';
        order.rescheduledDate = parsedDate;
        order.agent = null; // Agent will be re-assigned by admin
        order.trackingHistory.push({
            status: 'Rescheduled',
            actor: req.user._id,
            note: `Customer requested reschedule for ${parsedDate.toDateString()}`
        });

        await order.save();

        // Notify customer of reschedule confirmation
        if (order.customer && order.customer.email) {
            await sendStatusUpdateEmail(
                order.customer.email,
                order.customer.username,
                order._id,
                'Rescheduled',
                `Your delivery has been rescheduled for ${parsedDate.toDateString()}. A new agent will be assigned shortly.`
            );
        }

        res.status(200).json({ message: "Order rescheduled successfully. An agent will be re-assigned.", order });
    } catch (err) {
        res.status(500).json({ message: "Server error", error: err.message });
    }
}

// ─────────────────────────────────────────────────────────────
// @name getOrderTimelineController
// @desc Full order detail + immutable tracking history
// @access Private (owner customer, assigned agent, or admin)
// ─────────────────────────────────────────────────────────────
async function getOrderTimelineController(req, res) {
    try {
        const order = await orderModel
            .findById(req.params.orderId)
            .populate('customer', 'username email')
            .populate('agent', 'username email')
            .populate('pickupZoneId', 'zoneName')
            .populate('dropZoneId', 'zoneName')
            .populate('trackingHistory.actor', 'username role');

        if (!order) return res.status(404).json({ message: "Record index missing" });

        // Customers can only view their own order timeline
        if (req.user.role === 'customer' && order.customer._id.toString() !== req.user._id.toString()) {
            return res.status(403).json({ message: "Access forbidden: Not your order" });
        }

        // Agents can only view timelines for their assigned orders
        if (req.user.role === 'agent' && order.agent?._id.toString() !== req.user._id.toString()) {
            return res.status(403).json({ message: "Access forbidden: Order not assigned to you" });
        }

        res.status(200).json({ order });
    } catch (err) {
        res.status(500).json({ message: "Server error", error: err.message });
    }
}

module.exports = { 
    estimateChargeController,
    createOrderController, 
    getMyOrdersController,
    getAllOrdersController,
    getAgentOrdersController,
    updateOrderStatusController, 
    assignAgentController,
    rescheduleOrderController,
    getOrderTimelineController
};
