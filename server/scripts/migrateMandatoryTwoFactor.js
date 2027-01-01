import "dotenv/config";
import "../config/dns.js";

import mongoose from "mongoose";
import User from "../models/User.js";
import { initializeUserDataCrypto } from "../services/userDataCrypto.js";
import { decodeBase32 } from "../services/totp.js";

if (!process.argv.includes("--confirm")) {
    console.error(
        "This changes user access status. Back up MongoDB and stop the server, then rerun with --confirm."
    );
    process.exitCode = 1;
} else if (!process.env.MONGO_URI) {
    console.error("MONGO_URI is required to migrate user 2FA status.");
    process.exitCode = 1;
} else {
    try {
        await mongoose.connect(process.env.MONGO_URI);
        await initializeUserDataCrypto();
        const migration = [];

        for await (const user of User.find()
            .select("role totpEnabled +totpSecret")) {
            let enrolled = false;
            if (user.totpEnabled && user.totpSecret) {
                try {
                    decodeBase32(user.totpSecret);
                    enrolled = true;
                } catch {
                    throw new Error(
                        `Account ${user._id} is marked 2FA-enabled but has an invalid secret; resolve it before migrating.`
                    );
                }
            }
            migration.push({ user, enrolled });
        }

        let migrated = 0;
        for (const { user, enrolled } of migration) {
            const fields = {
                accountStatus: enrolled ? "active" : "pending_2fa",
                totpEnabled: enrolled
            };
            const result = await User.collection.updateOne(
                { _id: user._id },
                {
                    $set: fields,
                    ...(enrolled ? {} : { $unset: { totpSecret: "" } })
                }
            );
            migrated += result.modifiedCount;
        }

        console.log(`Updated 2FA status for ${migrated} account(s).`);
    } catch (error) {
        console.error("Mandatory 2FA migration failed:", error.message);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
}
