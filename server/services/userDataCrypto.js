import { randomBytes } from "node:crypto";
import UserDataKeyring from "../models/UserDataKeyring.js";
import {
    decryptKeyringFromStorage as decryptRootWrappedKeyring,
    encryptKeyringForStorage as encryptRootWrappedKeyring,
    readKeyring
} from "./keyManagement.js";
import {
    generateRsaKeyPair,
    rsaOaepDecryptText,
    rsaOaepEncryptText,
    rsaOaepMaxPlaintextBytes
} from "../utils/rsa.js";

const KEYRING_ID = "user-data-keyring-v1";
const FIELD_PREFIX = "RSA-OAEP-CUSTOM$1";
const USER_ENCRYPTED_FIELDS = new Set([
    "username",
    "email",
    "flatNumber",
    "totpSecret"
]);
export const RSA_OAEP_MAX_BYTES = 318;

let activeKeyring;

export const generateUserDataKeyring = ({ modulusLength = 3072 } = {}) => {
    const pair = generateRsaKeyPair({
        bits: modulusLength,
        keyId: `user-rsa-${Date.now()}-${randomBytes(8).toString("hex")}`
    });

    return {
        activeKeyId: pair.keyId,
        keys: [pair]
    };
};

export const encryptKeyringForStorage = (keyring, rootKeyring) =>
    encryptRootWrappedKeyring(keyring, rootKeyring);

export const decryptKeyringFromStorage = (wrapped, rootKeyring) =>
    decryptRootWrappedKeyring(wrapped, rootKeyring);

export const encryptUserFieldWithKey = (field, value, key) => {
    if (!USER_ENCRYPTED_FIELDS.has(field)) {
        throw new Error(`Unsupported encrypted user field: ${field}`);
    }
    if (value === undefined || value === null) return value;

    const maxLength = rsaOaepMaxPlaintextBytes(key.publicKey.n);
    if (Buffer.byteLength(String(value), "utf8") > maxLength) {
        throw new Error(`Profile fields must be ${maxLength} bytes or fewer`);
    }

    const ciphertext = rsaOaepEncryptText(String(value), {
        ...key.publicKey,
        keyId: key.keyId
    });
    return `${FIELD_PREFIX}$${key.keyId}$${ciphertext.toString("base64")}`;
};

export const decryptUserFieldWithKeyring = (field, value, keyring) => {
    if (!USER_ENCRYPTED_FIELDS.has(field)) {
        throw new Error(`Unsupported encrypted user field: ${field}`);
    }
    if (value === undefined || value === null) return value;

    const [prefix, version, keyId, encodedCiphertext, ...extra] =
        String(value).split("$");
    if (
        prefix !== "RSA-OAEP-CUSTOM" ||
        version !== "1" ||
        !keyId ||
        !encodedCiphertext ||
        extra.length > 0
    ) {
        throw new Error(`Stored ${field} is not valid custom RSA-OAEP ciphertext`);
    }

    const key = keyring.keys.find((entry) => entry.keyId === keyId);
    if (!key) {
        throw new Error(`User-data RSA key version ${keyId} is unavailable`);
    }

    try {
        const ciphertext = Buffer.from(encodedCiphertext, "base64");
        if (ciphertext.toString("base64") !== encodedCiphertext) {
            throw new Error("Invalid base64 ciphertext");
        }
        return rsaOaepDecryptText(ciphertext, {
            ...key.publicKey,
            ...key.privateKey
        });
    } catch {
        throw new Error(`Unable to decrypt stored ${field}`);
    }
};

export const initializeUserDataCrypto = async () => {
    const document = await UserDataKeyring.findById(KEYRING_ID).lean();
    if (!document) {
        throw new Error(
            "User-data RSA keyring is missing. Run `npm run user-data:setup`."
        );
    }

    activeKeyring = decryptKeyringFromStorage(
        document.encryptedData,
        await readKeyring()
    );

    const { default: User } = await import("../models/User.js");
    const userCount = await User.collection.countDocuments({});
    if (userCount > 0) {
        const protectedCount = await User.collection.countDocuments({
            username: { $type: "string", $regex: "^RSA-OAEP-CUSTOM\\$1\\$" },
            email: { $type: "string", $regex: "^RSA-OAEP-CUSTOM\\$1\\$" },
            $or: [
                { flatNumber: { $exists: false } },
                { flatNumber: null },
                {
                    flatNumber: {
                        $type: "string",
                        $regex: "^RSA-OAEP-CUSTOM\\$1\\$"
                    }
                }
            ]
        });
        if (protectedCount !== userCount) {
            activeKeyring = undefined;
            throw new Error(
                "Existing user profiles do not use custom RSA encryption. Stop the server, run `npm run user-data:reset -- --confirm`, then run `npm run user-data:setup`."
            );
        }

        const sample = await User.collection.findOne({});
        for (const field of ["username", "email", "flatNumber"]) {
            if (sample[field] !== undefined && sample[field] !== null) {
                decryptUserField(field, sample[field]);
            }
        }
    }
};

export const createInitialUserDataKeyring = async () => {
    const existing = await UserDataKeyring.findById(KEYRING_ID).lean();
    if (existing) {
        throw new Error(
            "User-data RSA keyring already exists; run `npm run user-data:reset -- --confirm` before fresh setup."
        );
    }

    const rootKeyring = await readKeyring();
    const keyring = generateUserDataKeyring();
    const encryptedData = encryptKeyringForStorage(keyring, rootKeyring);
    await UserDataKeyring.create({ _id: KEYRING_ID, encryptedData });
    return keyring.activeKeyId;
};

export const encryptUserField = (field, value) => {
    if (!activeKeyring) {
        throw new Error("User-data crypto is not initialized");
    }
    const key = activeKeyring.keys.find(
        (entry) => entry.keyId === activeKeyring.activeKeyId
    );
    if (!key) throw new Error("Active user-data RSA key is unavailable");
    return encryptUserFieldWithKey(field, value, key);
};

export const decryptUserField = (field, value) => {
    if (!activeKeyring) {
        throw new Error("User-data crypto is not initialized");
    }
    return decryptUserFieldWithKeyring(field, value, activeKeyring);
};

export const getStoredEncryptedUserField = async (field, userId) => {
    if (!USER_ENCRYPTED_FIELDS.has(field)) {
        throw new Error(`Unsupported encrypted user field: ${field}`);
    }

    const { default: User } = await import("../models/User.js");
    const user = await User.collection.findOne(
        { _id: userId },
        { projection: { [field]: 1 } }
    );
    const value = user?.[field];
    if (
        typeof value !== "string" ||
        !value.startsWith(`${FIELD_PREFIX}$`)
    ) {
        throw new Error(`Stored ${field} is not valid custom RSA-OAEP ciphertext`);
    }

    return value;
};

export const isUserDataCryptoInitialized = () => Boolean(activeKeyring);
