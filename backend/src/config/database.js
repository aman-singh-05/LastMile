const mongoose = require('mongoose');

async function connectDB() {
    try {
        const conn = await mongoose.connect(process.env.MONGO_URI);
        console.log(`Connected to MongoDB`);
    } catch (err) {
        console.error(`Database Connection Error: ${err.message}`);
        process.exit(1);
    }
}

module.exports = connectDB;