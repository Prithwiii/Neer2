import "dotenv/config";
import "../config/dns.js";

import { readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import mongoose from "mongoose";
import {
    readKeyring,
    writeKeyring
} from "../services/keyManagement.js";

const legacyPath = path.resolve(
    process.env.RSA_KEY_STORE_PATH ||
        path.join(os.homedir(), ".neer2", "rsa-keyring.json")
);

try {
    if (!process.env.MONGO_URI) {
        throw new Error("MONGO_URI is required to import the old RSA keyring.");
    }

    const keyring = JSON.parse(await readFile(legacyPath, "utf8"));
    await mongoose.connect(process.env.MONGO_URI);
    try {
        await readKeyring();
        throw new Error("An encrypted RSA keyring already exists in MongoDB.");
    } catch (error) {
        if (error.code !== "KEYRING_NOT_FOUND") throw error;
    }
    await writeKeyring(keyring);
    console.log(
        `Legacy keyring imported into MongoDB from ${legacyPath}. Keep the file only as a protected backup.`
    );
} catch (error) {
    console.error(`Legacy RSA keyring import failed: ${error.message}`);
    process.exitCode = 1;
} finally {
    await mongoose.disconnect();
}
