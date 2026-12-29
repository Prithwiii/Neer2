import dotenv from "dotenv";
dotenv.config();

import mongoose from "mongoose";
import connectDB from "../config/db.js";
import { createInitialUserDataKeyring } from "../services/userDataCrypto.js";

const run = async () => {
    await connectDB();
    const keyId = await createInitialUserDataKeyring();
    console.log(`Created custom RSA user-data keyring (${keyId}).`);
    await mongoose.disconnect();
};

run().catch(async (error) => {
    console.error("User-data key setup failed:", error.message);
    await mongoose.disconnect();
    process.exitCode = 1;
});
