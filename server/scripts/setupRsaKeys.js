import "dotenv/config";
import "../config/dns.js";

import mongoose from "mongoose";
import { readKeyring, writeKeyring, addKeyVersion } from "../services/keyManagement.js";
import { generateRsaKeyPair } from "../utils/rsa.js";

const rotate = process.argv.includes("--rotate");

try {
    if (!process.env.MONGO_URI) {
        throw new Error("MONGO_URI is required to store the RSA keyring in MongoDB.");
    }
    if (!process.env.RSA_KEYRING_ROOT_KEYS) {
        throw new Error(
            "Run `npm run rsa:generate-root`, then configure RSA_KEYRING_ROOT_KEYS before setup."
        );
    }

    await mongoose.connect(process.env.MONGO_URI);
    let keyring = { activeKeyId: "", keys: [] };
    try {
        keyring = await readKeyring();
        if (!rotate) {
            throw new Error(
                "RSA keys already exist. Use `npm run rsa:rotate` to add a new active version."
            );
        }
    } catch (error) {
        if (error.code !== "KEYRING_NOT_FOUND") throw error;
    }

    const pair = generateRsaKeyPair();
    const nextKeyring = addKeyVersion(keyring, pair);
    await writeKeyring(nextKeyring);
    console.log(`RSA feature key version ${pair.keyId} is now active in MongoDB.`);
} catch (error) {
    console.error(`RSA key setup failed: ${error.message}`);
    process.exitCode = 1;
} finally {
    await mongoose.disconnect();
}
