import { sha256 } from "../sha256.js";

const HASH_BYTES = 32;
export const MAC_KEY_BYTES = 32;

// ANSI X9.63 KDF with SHA-256 (SEC 1, section 3.6.1):
// SHA-256(Z || 1 || info) || SHA-256(Z || 2 || info) || ...
export const x963Kdf = (sharedSecret, length, sharedInfo = Buffer.alloc(0)) => {
    if (!Number.isSafeInteger(length) || length < 0) {
        throw new Error("Invalid KDF output length");
    }

    const blockCount = Math.ceil(length / HASH_BYTES);
    if (blockCount > 0xffffffff) {
        throw new Error("KDF output is too long");
    }

    const blocks = [];
    for (let counter = 1; counter <= blockCount; counter += 1) {
        const counterBytes = Buffer.alloc(4);
        counterBytes.writeUInt32BE(counter);
        blocks.push(
            sha256(Buffer.concat([sharedSecret, counterBytes, sharedInfo]))
        );
    }
    return Buffer.concat(blocks).subarray(0, length);
};

// SEC 1 takes the encryption key first. With an XOR keystream as long as the
// message, that would move the MAC key whenever the message length changes, so
// the MAC key is taken first here. This is a deliberate deviation from SEC 1.
export const deriveEciesKeys = (sharedSecret, ephemeralBytes, messageLength) => {
    const output = x963Kdf(
        sharedSecret,
        MAC_KEY_BYTES + messageLength,
        ephemeralBytes
    );
    return {
        macKey: output.subarray(0, MAC_KEY_BYTES),
        keystream: output.subarray(MAC_KEY_BYTES)
    };
};

export const xorKeystream = (input, keystream) => {
    if (input.length !== keystream.length) {
        throw new Error("Keystream must match the input length");
    }
    const output = Buffer.alloc(input.length);
    for (let index = 0; index < input.length; index += 1) {
        output[index] = input[index] ^ keystream[index];
    }
    return output;
};
