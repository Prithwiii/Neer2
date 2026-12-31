import { hmacSha256 } from "../hmac.js";

export const TAG_BYTES = 32;

const withLength = (bytes) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(bytes.length);
    return Buffer.concat([length, bytes]);
};

// tag = HMAC(macKey, header || ciphertext), where the header holds the
// algorithm, key ID and context. Each part carries its length, so bytes cannot
// be moved from one part to another without changing the tag.
export const createTag = (macKey, { algorithm, keyId, context, ciphertext }) =>
    hmacSha256(
        macKey,
        Buffer.concat([
            withLength(Buffer.from(algorithm, "utf8")),
            withLength(Buffer.from(keyId, "utf8")),
            withLength(Buffer.from(context, "utf8")),
            withLength(ciphertext)
        ])
    );

// Checks every byte before answering instead of stopping at the first mismatch.
export const verifyTag = (macKey, parts, tag) => {
    if (!Buffer.isBuffer(tag) || tag.length !== TAG_BYTES) return false;

    const expected = createTag(macKey, parts);
    let difference = 0;
    for (let index = 0; index < TAG_BYTES; index += 1) {
        difference |= expected[index] ^ tag[index];
    }
    return difference === 0;
};
