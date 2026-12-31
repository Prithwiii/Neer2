import "dotenv/config";
import "../config/dns.js";

import mongoose from "mongoose";
import {
    createEccKeyring,
    rewrapEccKeyring,
    rotateEccKeyring
} from "../services/eccKeyManagement.js";

try {
    if (!process.env.MONGO_URI) {
        throw new Error("MONGO_URI is required to store the ECC keyring in MongoDB.");
    }

    await mongoose.connect(process.env.MONGO_URI);
    if (process.argv.includes("--rewrap")) {
        await rewrapEccKeyring();
        console.log("ECC keyring re-encrypted with the active RSA root key.");
    } else if (process.argv.includes("--rotate")) {
        console.log(`ECC key ${await rotateEccKeyring()} is now active.`);
        console.log("Older records still open. Run `npm run ecc:reencrypt` to update them.");
    } else {
        console.log(`ECC key ${await createEccKeyring()} is now active.`);
    }
} catch (error) {
    console.error(`ECC key setup failed: ${error.message}`);
    process.exitCode = 1;
} finally {
    await mongoose.disconnect();
}
