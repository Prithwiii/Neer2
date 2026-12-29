import "dotenv/config";
import "../config/dns.js";

import mongoose from "mongoose";
import { rewrapKeyring } from "../services/keyManagement.js";

try {
    if (!process.env.MONGO_URI) {
        throw new Error("MONGO_URI is required to rewrap the RSA keyring.");
    }

    await mongoose.connect(process.env.MONGO_URI);
    await rewrapKeyring();
    console.log("MongoDB RSA keyring re-encrypted with its active root key.");
} catch (error) {
    console.error(`RSA keyring rewrap failed: ${error.message}`);
    process.exitCode = 1;
} finally {
    await mongoose.disconnect();
}
