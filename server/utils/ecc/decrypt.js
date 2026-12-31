import { computeSharedSecret } from "./ecdh.js";
import { ECIES_ALGORITHM, MAX_PLAINTEXT_BYTES } from "./encrypt.js";
import { deriveEciesKeys, xorKeystream } from "./kdf.js";
import { parsePrivateKey } from "./keyPair.js";
import { bigintToFieldBytes, decodePoint } from "./point.js";
import { verifyTag } from "./verifyTag.js";

// One message for every kind of bad package, so errors do not reveal which
// check failed.
const INVALID_CIPHERTEXT = "Invalid ECIES ciphertext";

const decodeBase64 = (value) => {
    if (typeof value !== "string") throw new Error(INVALID_CIPHERTEXT);
    const bytes = Buffer.from(value, "base64");
    if (bytes.toString("base64") !== value) throw new Error(INVALID_CIPHERTEXT);
    return bytes;
};

const decodeEphemeralKey = (bytes) => {
    try {
        const point = decodePoint(bytes);
        return {
            x: bigintToFieldBytes(point.x).toString("hex"),
            y: bigintToFieldBytes(point.y).toString("hex")
        };
    } catch {
        throw new Error(INVALID_CIPHERTEXT);
    }
};

// `key` is { keyId, d }.
export const eciesDecryptText = (encrypted, key, context = "") => {
    parsePrivateKey(key);
    if (typeof context !== "string") {
        throw new Error("ECIES context must be a string");
    }
    if (
        !encrypted ||
        encrypted.algorithm !== ECIES_ALGORITHM ||
        typeof encrypted.keyId !== "string" ||
        encrypted.keyId !== key.keyId
    ) {
        throw new Error(INVALID_CIPHERTEXT);
    }

    const ephemeralBytes = decodeBase64(encrypted.ephemeralPublicKey);
    const ciphertext = decodeBase64(encrypted.ciphertext);
    const tag = decodeBase64(encrypted.tag);
    if (ciphertext.length > MAX_PLAINTEXT_BYTES) {
        throw new Error(INVALID_CIPHERTEXT);
    }

    const sharedSecret = computeSharedSecret(
        key,
        decodeEphemeralKey(ephemeralBytes)
    );
    const { macKey, keystream } = deriveEciesKeys(
        sharedSecret,
        ephemeralBytes,
        ciphertext.length
    );

    // The tag must pass before anything is decrypted.
    const authentic = verifyTag(
        macKey,
        {
            algorithm: encrypted.algorithm,
            keyId: encrypted.keyId,
            context,
            ciphertext
        },
        tag
    );
    if (!authentic) throw new Error(INVALID_CIPHERTEXT);

    return xorKeystream(ciphertext, keystream).toString("utf8");
};
