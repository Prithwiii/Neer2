import dotenv from "dotenv";
dotenv.config();

import mongoose from "mongoose";
import connectDB from "../config/db.js";
import User from "../models/User.js";
import UserDataKeyring from "../models/UserDataKeyring.js";

const KEYRING_ID = "user-data-keyring-v1";
const LEGACY_LOOKUP_INDEXES = new Set([
    "username_lookup_unique",
    "email_lookup_unique",
    "flat_number_lookup"
]);

const run = async () => {
    if (!process.argv.includes("--confirm")) {
        throw new Error(
            "This reset deletes all user accounts and the user-data keyring, but leaves other feature data untouched. Stop the server, back up MongoDB if needed, and rerun with --confirm."
        );
    }

    await connectDB();
    const userResult = await User.deleteMany({});
    const keyringResult = await UserDataKeyring.deleteOne({ _id: KEYRING_ID });
    const existingIndexes = await User.collection.indexes();
    for (const index of existingIndexes) {
        if (LEGACY_LOOKUP_INDEXES.has(index.name)) {
            await User.collection.dropIndex(index.name);
        }
    }

    console.log(
        `Deleted ${userResult.deletedCount} user account(s) and ${keyringResult.deletedCount} old user-data keyring(s).`
    );
    console.log("The feature RSA keyring was not changed.");
};

run()
    .catch((error) => {
        console.error("User-data crypto reset failed:", error.message);
        process.exitCode = 1;
    })
    .finally(async () => {
        await mongoose.disconnect();
    });
