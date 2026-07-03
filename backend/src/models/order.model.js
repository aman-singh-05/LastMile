const mongoose = require('mongoose');

const TrackingLogSchema = new mongoose.Schema({
    status: { 
        type: String, 
        enum: ['Placed', 'Assigned', 'Picked Up', 'In Transit', 'Out for Delivery', 'Delivered', 'Failed', 'Rescheduled'] 
    },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    note: { type: String, default: '' },
    timestamp: { type: Date, default: Date.now }
}, { _id: false });

const OrderSchema = new mongoose.Schema({
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    agent: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    pickupAddress: { type: String, required: true },
    pickupPincode: { type: String, required: true },
    dropAddress: { type: String, required: true },
    dropPincode: { type: String, required: true },
    dimensions: {
        length: { type: Number, required: true },
        width: { type: Number, required: true },
        height: { type: Number, required: true }
    },
    actualWeight: { type: Number, required: true },
    chargeableWeight: { type: Number, required: true },
    orderType: { type: String, enum: ['B2B', 'B2C'], required: true },
    paymentType: { type: String, enum: ['Prepaid', 'COD'], required: true },
    totalCharge: { type: Number, required: true },
    pickupZoneId: { type: mongoose.Schema.Types.ObjectId, ref: 'Zone', default: null },
    dropZoneId: { type: mongoose.Schema.Types.ObjectId, ref: 'Zone', default: null },
    status: { 
        type: String, 
        enum: ['Placed', 'Assigned', 'Picked Up', 'In Transit', 'Out for Delivery', 'Delivered', 'Failed', 'Rescheduled'],
        default: 'Placed'
    },
    rescheduledDate: { type: Date, default: null },
    trackingHistory: [TrackingLogSchema]
}, { timestamps: true });

module.exports = mongoose.model('Order', OrderSchema);
