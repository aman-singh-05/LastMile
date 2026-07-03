const express = require('express');
const cookieParser = require('cookie-parser');
const path = require('path');
const authRouter = require('./routes/auth.route'); 
const zoneRouter = require('./routes/zone.route');
const rateCardRouter = require('./routes/rateCard.route');
const orderRouter = require('./routes/order.route'); 

const app = express();

// Body parsers
app.use(express.json());
app.use(cookieParser());

// Serve frontend static files
app.use(express.static(path.join(__dirname, '../../frontend')));

// API routes
app.use('/api/zones', zoneRouter);
app.use('/api/ratecards', rateCardRouter);
app.use('/api/auth', authRouter);
app.use('/api/orders', orderRouter); 

// Health check
app.get('/health', (req, res) => {
    res.status(200).json({ status: "active", message: "LastMile Logistics API is running" });
});

// Catch-all: serve frontend index for any non-API route (SPA fallback)
// Express v5 requires named wildcard parameter syntax
app.get('/{*splat}', (req, res) => {
    res.sendFile(path.join(__dirname, '../../frontend/index.html'));
});

module.exports = app;
