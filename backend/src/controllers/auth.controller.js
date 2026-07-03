const userModel = require('../models/user.model');
const blacklistModel = require('../models/blacklist.model');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

/**
 * @name registerUserController
 * @desc Controller to handle user registration
 * @access Public
 */
async function registerUserController(req, res) {
    const { username, email, password, role } = req.body;

    if (!username || !email || !password) {
        return res.status(400).json({ message: "Please provide all the required fields" });
    }

    try {
        const isUserAlreadyExists = await userModel.findOne({
            $or: [{ username }, { email }]
        });

        if (isUserAlreadyExists) {
            return res.status(400).json({ message: "User with the same username or email already exists" });
        }

        const hash = await bcrypt.hash(password, 10);

        const user = await userModel.create({
            username,
            email,
            password: hash,
            role: role || 'customer'
        });

        const token = jwt.sign({ id: user._id, username: user.username }, process.env.JWT_SECRET, { expiresIn: "1d" });
        res.cookie("token", token, { httpOnly: true, secure: process.env.NODE_ENV === "production" });

        res.status(201).json({
            message: "User registered successfully",
            user: { id: user._id, username: user.username, email: user.email, role: user.role }
        });
    } catch (err) {
        res.status(500).json({ message: "Server error", error: err.message });
    }
}

/**
 * @name loginUserController
 * @desc Verify login credentials and drop authorization cookie
 * @access Public
 */
async function loginUserController(req, res) {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({ message: "Please fill out all credentials fields" });
    }

    try {
        const user = await userModel.findOne({ email });
        if (!user) {
            return res.status(400).json({ message: "Invalid email or password" });
        }

        const isPasswordMatch = await bcrypt.compare(password, user.password);
        if (!isPasswordMatch) {
            return res.status(400).json({ message: "Invalid email or password" });
        }

        const token = jwt.sign({ id: user._id, username: user.username }, process.env.JWT_SECRET, { expiresIn: "1d" });
        res.cookie("token", token, { httpOnly: true, secure: process.env.NODE_ENV === "production" });

        res.status(200).json({
            message: "Login successful",
            user: { id: user._id, username: user.username, email: user.email, role: user.role }
        });
    } catch (err) {
        res.status(500).json({ message: "Server error", error: err.message });
    }
}

/**
 * @name logoutUserController
 * @desc Blacklist the current JWT token and clear the cookie
 * @access Private
 */
async function logoutUserController(req, res) {
    const token = req.cookies.token;
    if (!token) {
        return res.status(400).json({ message: "No active session found" });
    }
    try {
        await blacklistModel.create({ token });
        res.clearCookie("token");
        res.status(200).json({ message: "Successfully logged out" });
    } catch (err) {
        res.status(500).json({ message: "Server error", error: err.message });
    }
}

/**
 * @name getMeController
 * @desc Returns the currently authenticated user's profile
 * @access Private
 */
async function getMeController(req, res) {
    res.status(200).json({ user: req.user });
}

/**
 * @name assignAgentZoneController
 * @desc Admin assigns a delivery zone to an agent user
 * @access Private (admin only)
 */
async function assignAgentZoneController(req, res) {
    const { agentId, zoneId } = req.body;

    if (!agentId || !zoneId) {
        return res.status(400).json({ message: "Please provide agentId and zoneId" });
    }

    try {
        const agent = await userModel.findById(agentId);
        if (!agent || agent.role !== 'agent') {
            return res.status(400).json({ message: "User not found or is not a delivery agent" });
        }

        agent.assignedZone = zoneId;
        await agent.save();

        res.status(200).json({ message: "Zone assigned to agent successfully", agent: { id: agent._id, username: agent.username, assignedZone: agent.assignedZone } });
    } catch (err) {
        res.status(500).json({ message: "Server error", error: err.message });
    }
}

/**
 * @name getAllUsersController
 * @desc Admin fetches all users with optional role filter
 * @access Private (admin only)
 */
async function getAllUsersController(req, res) {
    try {
        const { role } = req.query;
        const filter = role ? { role } : {};
        const users = await userModel.find(filter).select('-password').populate('assignedZone', 'zoneName').sort({ createdAt: -1 });
        res.status(200).json({ users });
    } catch (err) {
        res.status(500).json({ message: "Server error", error: err.message });
    }
}

module.exports = { 
    registerUserController, 
    loginUserController, 
    logoutUserController, 
    getMeController,
    assignAgentZoneController,
    getAllUsersController
};
