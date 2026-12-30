import dotenv from "dotenv";
import mongoose from "mongoose";

import connectDB from "./config/db.js";
import User from "./models/User.js";
import { hashPassword } from "./utils/hashPassword.js";

dotenv.config();

const ADMIN_USERNAME = "NEER_ADMIN_0";
const ADMIN_EMAIL = "ADMIN0@NEER.COM".toLowerCase();

const seedAdmin = async () => {
    const password = process.env.ADMIN_PASS_NEER;
    if (typeof password !== "string" || !password.trim()) {
        throw new Error("ADMIN_PASS_NEER must be set to seed the admin account");
    }

    await connectDB();

    const existingUser = await User.findOne({
        $or: [
            { email: ADMIN_EMAIL },
            { username: ADMIN_USERNAME }
        ]
    });

    if (existingUser) {
        if (
            existingUser.email === ADMIN_EMAIL &&
            existingUser.username === ADMIN_USERNAME &&
            existingUser.role === "admin"
        ) {
            console.log("Seed admin account already exists.");
            return;
        }

        throw new Error(
            "The admin username or email belongs to a different account; resolve the conflict before seeding."
        );
    }

    await User.create({
        username: ADMIN_USERNAME,
        email: ADMIN_EMAIL,
        password: await hashPassword(password),
        role: "admin"
    });

    console.log("Seed admin account created.");
};

try {
    await seedAdmin();
} catch (error) {
    console.error("Admin seed failed:", error.message);
    process.exitCode = 1;
} finally {
    await mongoose.disconnect();
}
