const { Router } = require('express');
const authController = require('../controllers/auth.controller');
const { authUser, restrictTo } = require('../middlewares/auth.middlewares');

const authRouter = Router();

// Public routes
authRouter.post('/register', authController.registerUserController);
authRouter.post('/login', authController.loginUserController);

// Protected routes
authRouter.get('/logout', authUser, authController.logoutUserController);
authRouter.get('/get-me', authUser, authController.getMeController);

// Admin only — assign a zone to a delivery agent
authRouter.patch('/assign-zone', authUser, restrictTo('admin'), authController.assignAgentZoneController);

// Admin only — get all users (agents/customers list)
authRouter.get('/users', authUser, restrictTo('admin'), authController.getAllUsersController);

module.exports = authRouter;
