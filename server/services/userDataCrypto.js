import {
    constants,
    createCipheriv,
    createDecipheriv,
    createHmac,
    generateKeyPairSync,
    privateDecrypt,
    publicEncrypt,
    randomBytes,
    randomUUID
} from "node:crypto";
import UserDataKeyring from "../models/UserDataKeyring.js";

const KEYRING_ID = "user-data-keyring-v1";
const FIELD_PREFIX = "RSA-OAEP$1";
const WRAP_ALGORITHM = "aes-256-gcm";
const LOOKUP_FIELDS = new Set(["username", "email", "flatNumber"]);
export const RSA_OAEP_MAX_BYTES = 318;

let activeKeyring;

const normalizeLookupValue = (field, value) => {
    const text = String(value).trim();
    if (field === "email") return text.toLowerCase();
    if (field === "flatNumber") return text.toUpperCase();
    return text;
};

const getMasterKey = () => {
    const encoded = process.env.USER_DATA_KEY_ENCRYPTION_KEY;
    if (!encoded) {
        throw new Error(
            "USER_DATA_KEY_ENCRYPTION_KEY is missing. Generate a key with `npm run user-data:generate-master-key` and configure it outside MongoDB."
        );
    }

    const key = Buffer.from(encoded, "base64");
    if (
        key.length !== 32 ||
        key.toString("base64").replace(/=+$/, "") !== encoded.replace(/=+$/, "")
    ) {
        throw new Error(
            "USER_DATA_KEY_ENCRYPTION_KEY must be a base64-encoded 32-byte key"
        );
    }
    return key;
};

export const generateUserDataKeyring = ({ modulusLength = 3072 } = {}) => {
    const { publicKey, privateKey } = generateKeyPairSync("rsa", {
        modulusLength,
        publicKeyEncoding: { type: "spki", format: "pem" },
        privateKeyEncoding: { type: "pkcs8", format: "pem" }
    });
    const keyId = `user-rsa-${randomUUID()}`;

    return {
        activeKeyId: keyId,
        keys: [{ keyId, publicKey, privateKey }],
        hmacKey: randomBytes(32).toString("base64")
    };
};

export const encryptKeyringForStorage = (keyring, masterKey) => {
    if (!Buffer.isBuffer(masterKey) || masterKey.length !== 32) {
        throw new Error("User-data key wrapping key must be exactly 32 bytes");
    }

    const iv = randomBytes(12);
    const cipher = createCipheriv(WRAP_ALGORITHM, masterKey, iv);
    const ciphertext = Buffer.concat([
        cipher.update(JSON.stringify(keyring), "utf8"),
        cipher.final()
    ]);

    return {
        algorithm: WRAP_ALGORITHM,
        version: 1,
        iv: iv.toString("base64"),
        authTag: cipher.getAuthTag().toString("base64"),
        ciphertext: ciphertext.toString("base64")
    };
};

export const decryptKeyringFromStorage = (wrapped, masterKey) => {
    if (
        !Buffer.isBuffer(masterKey) ||
        masterKey.length !== 32 ||
        !wrapped ||
        wrapped.algorithm !== WRAP_ALGORITHM ||
        wrapped.version !== 1
    ) {
        throw new Error("Stored user-data keyring is invalid");
    }

    try {
        const decipher = createDecipheriv(
            WRAP_ALGORITHM,
            masterKey,
            Buffer.from(wrapped.iv, "base64")
        );
        decipher.setAuthTag(Buffer.from(wrapped.authTag, "base64"));
        const plaintext = Buffer.concat([
            decipher.update(Buffer.from(wrapped.ciphertext, "base64")),
            decipher.final()
        ]).toString("utf8");
        const keyring = JSON.parse(plaintext);

        if (
            typeof keyring.activeKeyId !== "string" ||
            !Array.isArray(keyring.keys) ||
            !keyring.keys.some((key) => key.keyId === keyring.activeKeyId) ||
            typeof keyring.hmacKey !== "string" ||
            Buffer.from(keyring.hmacKey, "base64").length !== 32
        ) {
            throw new Error("Decrypted user-data keyring has an invalid shape");
        }

        for (const key of keyring.keys) {
            if (
                typeof key.keyId !== "string" ||
                typeof key.publicKey !== "string" ||
                typeof key.privateKey !== "string"
            ) {
                throw new Error("Decrypted user-data RSA key is invalid");
            }
        }

        return keyring;
    } catch (error) {
        if (error.message.includes("keyring") || error.message.includes("RSA key")) {
            throw error;
        }
        throw new Error("Unable to decrypt the stored user-data keyring");
    }
};

export const encryptUserFieldWithKey = (field, value, key) => {
    if (!LOOKUP_FIELDS.has(field)) {
        throw new Error(`Unsupported encrypted user field: ${field}`);
    }
    if (value === undefined || value === null) return value;

    const ciphertext = publicEncrypt(
        {
            key: key.publicKey,
            padding: constants.RSA_PKCS1_OAEP_PADDING,
            oaepHash: "sha256"
        },
        Buffer.from(String(value), "utf8")
    );
    return `${FIELD_PREFIX}$${key.keyId}$${ciphertext.toString("base64")}`;
};

export const decryptUserFieldWithKeyring = (field, value, keyring) => {
    if (!LOOKUP_FIELDS.has(field)) {
        throw new Error(`Unsupported encrypted user field: ${field}`);
    }
    if (value === undefined || value === null) return value;

    const [prefix, version, keyId, encodedCiphertext, ...extra] =
        String(value).split("$");
    if (
        prefix !== "RSA-OAEP" ||
        version !== "1" ||
        !keyId ||
        !encodedCiphertext ||
        extra.length > 0
    ) {
        throw new Error(`Stored ${field} is not valid RSA-OAEP ciphertext`);
    }

    const key = keyring.keys.find((entry) => entry.keyId === keyId);
    if (!key) {
        throw new Error(`User-data RSA key version ${keyId} is unavailable`);
    }

    try {
        return privateDecrypt(
            {
                key: key.privateKey,
                padding: constants.RSA_PKCS1_OAEP_PADDING,
                oaepHash: "sha256"
            },
            Buffer.from(encodedCiphertext, "base64")
        ).toString("utf8");
    } catch {
        throw new Error(`Unable to decrypt stored ${field}`);
    }
};

export const createUserDataLookup = (field, value, hmacKey) => {
    if (!LOOKUP_FIELDS.has(field)) {
        throw new Error(`Unsupported user lookup field: ${field}`);
    }
    if (typeof value !== "string" || !value.trim()) {
        throw new Error(`${field} lookup value must be a non-empty string`);
    }

    return createHmac("sha256", hmacKey)
        .update(`${field}\0${normalizeLookupValue(field, value)}`, "utf8")
        .digest("hex");
};

export const initializeUserDataCrypto = async () => {
    const document = await UserDataKeyring.findById(KEYRING_ID).lean();
    if (!document) {
        throw new Error(
            "User-data RSA keyring is missing. Configure USER_DATA_KEY_ENCRYPTION_KEY, then run `npm run user-data:setup`."
        );
    }

    activeKeyring = decryptKeyringFromStorage(
        document.encryptedData,
        getMasterKey()
    );

    const { default: User } = await import("../models/User.js");
    const userCount = await User.collection.countDocuments({});
    if (userCount > 0) {
        const protectedCount = await User.collection.countDocuments({
            username: /^RSA-OAEP\$1\$/,
            email: /^RSA-OAEP\$1\$/,
            usernameIndex: { $type: "string" },
            emailIndex: { $type: "string" },
            $or: [
                { flatNumber: { $exists: false } },
                { flatNumber: null },
                {
                    flatNumber: /^RSA-OAEP\$1\$/,
                    flatNumberIndex: { $type: "string" }
                }
            ]
        });
        if (protectedCount !== userCount) {
            activeKeyring = undefined;
            throw new Error(
                "Some user records are not encrypted. Stop the server and run `npm run user-data:migrate` before starting it."
            );
        }

        const sample = await User.collection.findOne({});
        for (const field of ["username", "email", "flatNumber"]) {
            if (sample[field] !== undefined && sample[field] !== null) {
                decryptUserField(field, sample[field]);
            }
        }
    }

    await User.createIndexes();
};

export const createInitialUserDataKeyring = async () => {
    const existing = await UserDataKeyring.findById(KEYRING_ID).lean();
    if (existing) {
        throw new Error(
            "User-data RSA keyring already exists; refusing to overwrite it"
        );
    }

    const keyring = generateUserDataKeyring();
    const encryptedData = encryptKeyringForStorage(keyring, getMasterKey());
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

export const getUserDataLookup = (field, value) => {
    if (!activeKeyring) {
        throw new Error("User-data crypto is not initialized");
    }
    return createUserDataLookup(
        field,
        value,
        Buffer.from(activeKeyring.hmacKey, "base64")
    );
};

export const isUserDataCryptoInitialized = () => Boolean(activeKeyring);
export const getUserDataMasterKey = getMasterKey;
