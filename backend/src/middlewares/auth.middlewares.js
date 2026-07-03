const jwt = require('jsonwebtoken');
const userModel = require('../models/user.model');
const blacklistModel = require('../models/blacklist.model');

/**
 * @name authUser
 * @desc Verify JWT from HTTP-only cookies or Authorization headers and contextually bind user payload
 */
async function authUser(req, res, next) {
    let token = null;

    // 1. Safely extract token from cookies or fallback to Authorization headers
    if (req.cookies && req.cookies.token) {
        token = req.cookies.token;
    } else if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
        token = req.headers.authorization.split(' ')[1];
    }

    // 2. Terminate immediately if no token structure exists
    if (!token) {
        return res.status(401).json({ message: "Unauthorized access: Token missing" });
    }

    try {
        const isBlacklisted = await blacklistModel.findOne({ token });
        if (isBlacklisted) {
            return res.status(401).json({ message: "Token expired or logged out" });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const user = await userModel.findById(decoded.id).select('-password');
        
        if (!user) {
            return res.status(401).json({ message: "User account no longer exists" });
        }

        req.user = user;
        next();
    } catch (err) {
        res.status(401).json({ message: "Invalid token validation string" });
    }
}

/**
 * @name restrictTo
 * @desc Explicit role validation checkpoint middleware
 */
function restrictTo(...roles) {
    return (req, res, next) => {
        if (!roles.includes(req.user.role)) {
            return res.status(403).json({ message: "Forbidden: Access level insufficient" });
        }
        next();
    };
}

module.exports = { authUser, restrictTo };