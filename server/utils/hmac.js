import { createHmac } from "node:crypto";
export const hmac = (algorithm, key, message) =>
    createHmac(algorithm, key).update(message).digest();

import { sha256 } from "./sha256.js";

const BLOCK_BYTES = 64;

// HMAC-SHA-256 (RFC 2104 / FIPS 198-1), built on the project's own SHA-256.
export const hmacSha256 = (key, message) => {
    const shortKey = key.length > BLOCK_BYTES ? sha256(key) : key;
    const innerPad = Buffer.alloc(BLOCK_BYTES, 0x36);
    const outerPad = Buffer.alloc(BLOCK_BYTES, 0x5c);

    for (let index = 0; index < shortKey.length; index += 1) {
        innerPad[index] ^= shortKey[index];
        outerPad[index] ^= shortKey[index];
    }

    return sha256(
        Buffer.concat([outerPad, sha256(Buffer.concat([innerPad, message]))])
    );
};
