import dotenv from "dotenv";
dotenv.config();

import mongoose from "mongoose";
import connectDB from "../config/db.js";
import User from "../models/User.js";
import UserDataKeyring from "../models/UserDataKeyring.js";
import {
    createUserDataLookup,
    decryptKeyringFromStorage,
    decryptUserFieldWithKeyring,
    encryptUserFieldWithKey,
    getUserDataMasterKey
} from "../services/userDataCrypto.js";

const KEYRING_ID = "user-data-keyring-v1";
const fields = ["username", "email", "flatNumber"];
const isEncrypted = (value) =>
    typeof value === "string" && value.startsWith("RSA-OAEP$1$");

const run = async () => {
    if (!process.argv.includes("--confirm")) {
        throw new Error(
            "This migration writes encrypted values to MongoDB. Review the backup and rerun with --confirm."
        );
    }

    await connectDB();
    const keyringDocument = await UserDataKeyring.findById(KEYRING_ID).lean();
    if (!keyringDocument) {
        throw new Error("Run `npm run user-data:setup` before this migration");
    }

    const keyring = decryptKeyringFromStorage(
        keyringDocument.encryptedData,
        getUserDataMasterKey()
    );
    const activeKey = keyring.keys.find(
        (key) => key.keyId === keyring.activeKeyId
    );
    if (!activeKey) throw new Error("Active user-data RSA key is unavailable");

    const users = await User.collection.find({}).toArray();
    const seen = { username: new Set(), email: new Set() };
    const operations = [];

    for (const user of users) {
        const plaintext = {};
        for (const field of fields) {
            if (user[field] === undefined || user[field] === null) continue;
            plaintext[field] = isEncrypted(user[field])
                ? decryptUserFieldWithKeyring(field, user[field], keyring)
                : user[field];
        }

        for (const field of ["username", "email"]) {
            if (typeof plaintext[field] !== "string" || !plaintext[field].trim()) {
                throw new Error(
                    `User ${user._id} has a missing or invalid ${field}; no records were changed`
                );
            }

            const lookup = createUserDataLookup(
                field,
                plaintext[field],
                Buffer.from(keyring.hmacKey, "base64")
            );
            if (seen[field].has(lookup)) {
                throw new Error(
                    `Duplicate ${field} values prevent a unique lookup index; no records were changed`
                );
            }
            seen[field].add(lookup);
        }

        const set = {
            username: isEncrypted(user.username)
                ? user.username
                : encryptUserFieldWithKey("username", plaintext.username, activeKey),
            email: isEncrypted(user.email)
                ? user.email
                : encryptUserFieldWithKey("email", plaintext.email, activeKey),
            usernameIndex: createUserDataLookup(
                "username",
                plaintext.username,
                Buffer.from(keyring.hmacKey, "base64")
            ),
            emailIndex: createUserDataLookup(
                "email",
                plaintext.email,
                Buffer.from(keyring.hmacKey, "base64")
            )
        };
        const unset = {};

        if (plaintext.flatNumber) {
            set.flatNumber = isEncrypted(user.flatNumber)
                ? user.flatNumber
                : encryptUserFieldWithKey(
                    "flatNumber",
                    plaintext.flatNumber,
                    activeKey
                );
            set.flatNumberIndex = createUserDataLookup(
                "flatNumber",
                plaintext.flatNumber,
                Buffer.from(keyring.hmacKey, "base64")
            );
        } else {
            unset.flatNumberIndex = "";
            if (user.flatNumber !== undefined) unset.flatNumber = "";
        }

        const update = { $set: set };
        if (Object.keys(unset).length > 0) update.$unset = unset;

        operations.push({
            updateOne: {
                filter: { _id: user._id },
                update
            }
        });
    }

    if (operations.length > 0) {
        await User.collection.bulkWrite(operations, { ordered: true });
    }

    await User.createIndexes();
    const existingIndexes = await User.collection.indexes();
    for (const index of existingIndexes) {
        if (
            index.unique &&
            (index.key?.username === 1 || index.key?.email === 1)
        ) {
            await User.collection.dropIndex(index.name);
        }
    }

    console.log(`Encrypted profile data for ${operations.length} user(s).`);
};

run()
    .catch((error) => {
        console.error("User-data migration failed:", error.message);
        process.exitCode = 1;
    })
    .finally(async () => {
        await mongoose.disconnect();
    });
