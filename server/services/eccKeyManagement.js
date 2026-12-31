import EncryptedKeyring from "../models/EncryptedKeyring.js";
import {
    generateEccKeyPair,
    parsePrivateKey,
    parsePublicKey
} from "../utils/ecc/keyPair.js";
import { hmacSha256 } from "../utils/hmac.js";
import { rsaDecryptText, rsaEncryptText } from "../utils/rsa.js";
import { addKeyVersion, readRootKeyring } from "./keyManagement.js";

const KEYRING_DOCUMENT_ID = "ecc-feature-keyring";
const KEYRING_ALGORITHM = "RSA-WRAPPED-ECC-KEYRING-V1";
const MAC_KEY_LABEL = "neer-ecc-keyring-mac-v1";

const validateEccKeyring = (keyring) => {
    if (
        !keyring ||
        typeof keyring.activeKeyId !== "string" ||
        !Array.isArray(keyring.keys) ||
        !keyring.keys.some((key) => key.keyId === keyring.activeKeyId)
    ) {
        throw new Error("Feature ECC keyring is invalid");
    }
    for (const key of keyring.keys) {
        if (typeof key.keyId !== "string") {
            throw new Error("Feature ECC keyring is invalid");
        }
        parsePublicKey(key.publicKey);
        parsePrivateKey(key.privateKey);
    }
    return keyring;
};

// The wrapped keyring also carries an HMAC, because the RSA wrapping hides the
// keys but would not notice if someone changed the stored blocks. The MAC key
// comes from the root private key, so it never needs to be stored.
const createKeyringTag = (wrapped, rootKey) => {
    const macKey = hmacSha256(
        Buffer.from(rootKey.privateKey.d, "utf8"),
        Buffer.from(MAC_KEY_LABEL, "utf8")
    );
    const message = JSON.stringify([
        KEYRING_ALGORITHM,
        wrapped.keyId,
        wrapped.byteLength,
        wrapped.blocks
    ]);
    return hmacSha256(macKey, Buffer.from(message, "utf8"));
};

const tagsMatch = (expected, storedTag) => {
    const actual = Buffer.from(String(storedTag || ""), "base64");
    if (actual.length !== expected.length) return false;
    let difference = 0;
    for (let index = 0; index < expected.length; index += 1) {
        difference |= expected[index] ^ actual[index];
    }
    return difference === 0;
};

export const wrapEccKeyring = (keyring, rootKeyring) => {
    validateEccKeyring(keyring);
    const rootKey = rootKeyring.keys.find(
        (key) => key.keyId === rootKeyring.activeKeyId
    );
    if (!rootKey) throw new Error("Active RSA root key is unavailable");

    const wrapped = rsaEncryptText(JSON.stringify(keyring), {
        ...rootKey.publicKey,
        keyId: rootKey.keyId
    });
    return {
        ...wrapped,
        algorithm: KEYRING_ALGORITHM,
        tag: createKeyringTag(wrapped, rootKey).toString("base64")
    };
};

export const unwrapEccKeyring = (wrapped, rootKeyring) => {
    if (
        !wrapped ||
        wrapped.algorithm !== KEYRING_ALGORITHM ||
        typeof wrapped.keyId !== "string"
    ) {
        throw new Error("Stored ECC keyring is invalid");
    }

    const rootKey = rootKeyring.keys.find((key) => key.keyId === wrapped.keyId);
    if (!rootKey) {
        throw new Error(
            `RSA root key ${wrapped.keyId} is unavailable; retain old root versions during rotation`
        );
    }
    if (!tagsMatch(createKeyringTag(wrapped, rootKey), wrapped.tag)) {
        throw new Error("Stored ECC keyring failed its integrity check");
    }

    return validateEccKeyring(
        JSON.parse(
            rsaDecryptText(wrapped, {
                ...rootKey.publicKey,
                ...rootKey.privateKey,
                keyId: rootKey.keyId
            })
        )
    );
};

export const readEccKeyring = async () => {
    const document = await EncryptedKeyring.findById(KEYRING_DOCUMENT_ID).lean();
    if (!document) {
        const error = new Error(
            "ECC keyring is missing in MongoDB. Run `npm run ecc:setup`."
        );
        error.code = "ECC_KEYRING_NOT_FOUND";
        throw error;
    }
    return unwrapEccKeyring(document.encryptedData, readRootKeyring());
};

const replaceEccKeyring = async (keyring) => {
    const result = await EncryptedKeyring.updateOne(
        { _id: KEYRING_DOCUMENT_ID },
        { $set: { encryptedData: wrapEccKeyring(keyring, readRootKeyring()) } }
    );
    if (result.matchedCount !== 1) {
        throw new Error("ECC keyring is missing in MongoDB");
    }
};

// Uses create, not an upsert, so two people running setup at the same time
// cannot overwrite each other's key.
export const createEccKeyring = async () => {
    const pair = generateEccKeyPair();
    try {
        await EncryptedKeyring.create({
            _id: KEYRING_DOCUMENT_ID,
            encryptedData: wrapEccKeyring(
                addKeyVersion({ activeKeyId: "", keys: [] }, pair),
                readRootKeyring()
            )
        });
    } catch (error) {
        if (error.code === 11000) {
            throw new Error(
                "ECC keys already exist. Use `npm run ecc:rotate` to add a new active version."
            );
        }
        throw error;
    }
    return pair.keyId;
};

// Old keys stay in the keyring so records encrypted with them still open.
export const rotateEccKeyring = async () => {
    const pair = generateEccKeyPair();
    await replaceEccKeyring(addKeyVersion(await readEccKeyring(), pair));
    return pair.keyId;
};

// Re-encrypts the same ECC keys after the RSA root key has been changed.
export const rewrapEccKeyring = async () =>
    replaceEccKeyring(await readEccKeyring());

export const getEccPublicKeyDistribution = async () => {
    const keyring = await readEccKeyring();
    return {
        curve: "P-256",
        activeKeyId: keyring.activeKeyId,
        keys: keyring.keys.map(({ keyId, version, createdAt, publicKey }) => ({
            keyId,
            version,
            createdAt,
            publicKey
        }))
    };
};
