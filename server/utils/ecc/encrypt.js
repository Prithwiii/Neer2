// Academic-only ECC over P-256; this is intentionally not production security.
import { computeSharedSecret } from "./ecdh.js";
import { deriveEccKeys, xorKeystream } from "./kdf.js";
import { generateEccKeyPair, parsePublicKey } from "./keyPair.js";
import { encodePoint } from "./point.js";
import { createTag } from "./verifyTag.js";

export const ECC_ALGORITHM = "ECIES-P256-X963SHA256-XOR-HMACSHA256-V1";
export const MAX_PLAINTEXT_BYTES = 1_000_000;

// `key` is { keyId, x, y }. `context` is optional public text, such as a record
// ID. It is not stored in the package, but decryption fails without the same
// value.
export const eccEncryptText = (text, key, context = "") => {
    if (typeof text !== "string") {
        throw new Error("ECC plaintext must be a string");
    }
    if (typeof context !== "string") {
        throw new Error("ECC context must be a string");
    }
    if (typeof key?.keyId !== "string" || !key.keyId) {
        throw new Error("ECC key ID is required");
    }
    const message = Buffer.from(text, "utf8");
    if (message.toString("utf8") !== text) {
        throw new Error("ECC plaintext is not valid Unicode text");
    }
    if (message.length > MAX_PLAINTEXT_BYTES) {
        throw new Error(`ECC plaintext exceeds ${MAX_PLAINTEXT_BYTES} bytes`);
    }

    // A new ephemeral key for every message means the keystream never repeats,
    // so no separate nonce is needed.
    const ephemeral = generateEccKeyPair();
    const ephemeralBytes = encodePoint(parsePublicKey(ephemeral.publicKey));
    const sharedSecret = computeSharedSecret(ephemeral.privateKey, key);
    const { macKey, keystream } = deriveEccKeys(
        sharedSecret,
        ephemeralBytes,
        message.length
    );
    const ciphertext = xorKeystream(message, keystream);
    const tag = createTag(macKey, {
        algorithm: ECC_ALGORITHM,
        keyId: key.keyId,
        context,
        ciphertext
    });

    return {
        algorithm: ECC_ALGORITHM,
        keyId: key.keyId,
        ephemeralPublicKey: ephemeralBytes.toString("base64"),
        ciphertext: ciphertext.toString("base64"),
        tag: tag.toString("base64")
    };
};
