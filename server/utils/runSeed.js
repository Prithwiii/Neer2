import "dotenv/config";

import mongoose from "mongoose";
import connectDB from "../config/db.js";

export const runSeed = async (name, seed) => {
    try {
        await connectDB();
        await seed();
        console.log(`${name} seed complete.`);
    } catch (error) {
        console.error(`${name} seed failed:`, error.message);
        process.exitCode = 1;
    } finally {
        if (mongoose.connection.readyState !== 0) {
            await mongoose.disconnect();
        }
    }
};
