const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({
    username: { type: String, required: true, unique: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    role: { 
        type: String, 
        enum: ['admin', 'customer', 'agent'], 
        required: true,
        default: 'customer'
    },
    assignedZone: { type: mongoose.Schema.Types.ObjectId, ref: 'Zone', default: null }
}, { timestamps: true });

module.exports = mongoose.model('User', UserSchema);