import EncryptedKeyring from "../models/EncryptedKeyring.js";
import {
    rsaDecryptText,
    rsaEncryptText
} from "../utils/rsa.js";

const KEYRING_DOCUMENT_ID = "feature-keyring";
const KEYRING_ALGORITHM = "RSA-TEXTBOOK-KEYRING-V1";
const FEATURE_DATA_ALGORITHM = "RSA-TEXTBOOK-BLOCKS-V1";
const DECIMAL_INTEGER = /^\d+$/;

export const readRootKeyring = () => {
    const raw = process.env.RSA_KEYRING_ROOT_KEYS;
    if (!raw) {
        throw new Error(
            "RSA_KEYRING_ROOT_KEYS is missing. Run `npm run rsa:generate-root` and configure the output outside MongoDB."
        );
    }

    let rootKeyring;
    try {
        rootKeyring = JSON.parse(raw);
    } catch {
        throw new Error("RSA_KEYRING_ROOT_KEYS must contain valid JSON");
    }

    if (
        !rootKeyring ||
        typeof rootKeyring.activeKeyId !== "string" ||
        !Array.isArray(rootKeyring.keys) ||
        !rootKeyring.keys.some((key) => key.keyId === rootKeyring.activeKeyId)
    ) {
        throw new Error("RSA_KEYRING_ROOT_KEYS has an invalid keyring shape");
    }

    for (const key of rootKeyring.keys) {
        if (
            typeof key.keyId !== "string" ||
            !DECIMAL_INTEGER.test(key.publicKey?.n || "") ||
            !DECIMAL_INTEGER.test(key.publicKey?.e || "") ||
            !DECIMAL_INTEGER.test(key.privateKey?.d || "")
        ) {
            throw new Error(`Root RSA key ${key.keyId || "(unnamed)"} is invalid`);
        }
    }

    return rootKeyring;
};

const validateFeatureKeyring = (keyring) => {
    if (
        !keyring ||
        typeof keyring.activeKeyId !== "string" ||
        !Array.isArray(keyring.keys) ||
        !keyring.keys.some((key) => key.keyId === keyring.activeKeyId)
    ) {
        throw new Error("Feature RSA keyring is invalid");
    }

    for (const key of keyring.keys) {
        if (
            typeof key.keyId !== "string" ||
            !DECIMAL_INTEGER.test(key.publicKey?.n || "") ||
            !DECIMAL_INTEGER.test(key.publicKey?.e || "") ||
            !DECIMAL_INTEGER.test(key.privateKey?.d || "")
        ) {
            throw new Error(`Feature RSA key ${key.keyId || "(unnamed)"} is invalid`);
        }
    }

    return keyring;
};

export const encryptKeyringForStorage = (keyring, rootKeyring) => {
    validateFeatureKeyring(keyring);
    const rootKey = rootKeyring.keys.find(
        (key) => key.keyId === rootKeyring.activeKeyId
    );
    if (!rootKey) throw new Error("Active RSA root key is unavailable");

    return {
        algorithm: KEYRING_ALGORITHM,
        ...rsaEncryptText(JSON.stringify(keyring), {
            ...rootKey.publicKey,
            keyId: rootKey.keyId
        })
    };
};

export const decryptKeyringFromStorage = (encryptedData, rootKeyring) => {
    if (
        !encryptedData ||
        encryptedData.algorithm !== KEYRING_ALGORITHM ||
        typeof encryptedData.keyId !== "string"
    ) {
        throw new Error("Stored RSA keyring ciphertext is invalid");
    }

    const rootKey = rootKeyring.keys.find(
        (key) => key.keyId === encryptedData.keyId
    );
    if (!rootKey) {
        throw new Error(
            `RSA root key ${encryptedData.keyId} is unavailable; retain old root versions during rotation`
        );
    }

    const plaintext = rsaDecryptText(encryptedData, {
        ...rootKey.publicKey,
        ...rootKey.privateKey,
        keyId: rootKey.keyId
    });
    return validateFeatureKeyring(JSON.parse(plaintext));
};

export const readKeyring = async () => {
    const document = await EncryptedKeyring.findById(KEYRING_DOCUMENT_ID).lean();
    if (!document) {
        const error = new Error(
            "Encrypted RSA keyring is missing in MongoDB. Run `npm run rsa:setup`."
        );
        error.code = "KEYRING_NOT_FOUND";
        throw error;
    }

    return decryptKeyringFromStorage(
        document.encryptedData,
        readRootKeyring()
    );
};

export const writeKeyring = async (keyring) => {    
    const encryptedData = encryptKeyringForStorage(
        keyring,
        readRootKeyring()
    );
    await EncryptedKeyring.findOneAndUpdate(
        { _id: KEYRING_DOCUMENT_ID },
        { $set: { encryptedData } },
        { upsert: true, setDefaultsOnInsert: true }
    );
};

export const addKeyVersion = (keyring, pair) => {
    if (keyring.keys.some((key) => key.keyId === pair.keyId)) {
        throw new Error(`RSA key ID already exists: ${pair.keyId}`);
    }

    const version =
        keyring.keys.reduce(
            (highest, key) => Math.max(highest, Number(key.version) || 0),
            0
        ) + 1;
    const nextPair = { ...pair, version };

    return {
        activeKeyId: nextPair.keyId,
        keys: [...keyring.keys, nextPair]
    };
};

export const encryptFeatureData = async (value, keyring) => {
    const activeKeyring = keyring ?? await readKeyring();
    const activeKey = activeKeyring.keys.find(
        (key) => key.keyId === activeKeyring.activeKeyId
    );
    if (!activeKey) throw new Error("Active RSA key is unavailable");

    const ciphertext = rsaEncryptText(JSON.stringify(value), {
        ...activeKey.publicKey,
        keyId: activeKey.keyId
    });
    return { ...ciphertext, algorithm: FEATURE_DATA_ALGORITHM };
};

export const decryptFeatureData = async (ciphertext, keyring) => {
    if (
        !ciphertext ||
        ciphertext.algorithm !== FEATURE_DATA_ALGORITHM ||
        typeof ciphertext.keyId !== "string"
    ) {
        throw new Error("Invalid encrypted feature data");
    }

    const activeKeyring = keyring ?? await readKeyring();
    const key = activeKeyring.keys.find((entry) => entry.keyId === ciphertext.keyId);
    if (!key) {
        throw new Error(`RSA key version ${ciphertext.keyId} is unavailable`);
    }

    const plaintext = rsaDecryptText(ciphertext, {
        ...key.publicKey,
        ...key.privateKey,
        keyId: key.keyId
    });
    return JSON.parse(plaintext);
};

export const getPublicKeyDistribution = async () => {
    const keyring = await readKeyring();
    return {
        activeKeyId: keyring.activeKeyId,
        keys: keyring.keys.map(({ keyId, version, createdAt, publicKey }) => ({
            keyId,
            version,
            createdAt,
            publicKey
        }))
    };
};

export const rewrapKeyring = async () => {
    const keyring = await readKeyring();
    await writeKeyring(keyring);
};
