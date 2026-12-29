// Academic-only textbook RSA; this is intentionally not production security.
import { randomBytes } from "node:crypto";
import { sha256 } from "./sha256.js";

const PUBLIC_EXPONENT = 65537n;
const SMALL_PRIMES = [
    3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n, 41n, 43n, 47n
];
const MAX_PLAINTEXT_BYTES = 1_000_000;

const bitLength = (value) => value.toString(2).length;

const randomBigInt = (bits) => {
    const bytes = randomBytes(Math.ceil(bits / 8));
    const excessBits = bytes.length * 8 - bits;
    bytes[0] &= 0xff >>> excessBits;
    return BigInt(`0x${bytes.toString("hex")}`);
};

const gcd = (left, right) => {
    while (right !== 0n) {
        [left, right] = [right, left % right];
    }
    return left;
};

export const modularExponentiation = (base, exponent, modulus) => {
    if (modulus <= 0n || exponent < 0n) {
        throw new Error("Invalid modular exponentiation input");
    }

    let result = 1n;
    let value = base % modulus;
    let power = exponent;

    while (power > 0n) {
        if (power & 1n) {
            result = (result * value) % modulus;
        }
        value = (value * value) % modulus;
        power >>= 1n;
    }

    return result;
};

const isProbablePrime = (candidate, rounds = 24) => {
    if (candidate < 2n) return false;
    if (candidate === 2n || candidate === 3n) return true;
    if (candidate % 2n === 0n) return false;

    for (const prime of SMALL_PRIMES) {
        if (candidate === prime) return true;
        if (candidate % prime === 0n) return false;
    }

    let oddPart = candidate - 1n;
    let powersOfTwo = 0;
    while (oddPart % 2n === 0n) {
        oddPart /= 2n;
        powersOfTwo += 1;
    }

    for (let round = 0; round < rounds; round += 1) {
        const base = 2n + randomBigInt(bitLength(candidate)) % (candidate - 3n);
        let value = modularExponentiation(base, oddPart, candidate);

        if (value === 1n || value === candidate - 1n) continue;

        let witnessPassed = false;
        for (let power = 1; power < powersOfTwo; power += 1) {
            value = (value * value) % candidate;
            if (value === candidate - 1n) {
                witnessPassed = true;
                break;
            }
        }

        if (!witnessPassed) return false;
    }

    return true;
};

const generatePrime = (bits) => {
    while (true) {
        const candidate =
            randomBigInt(bits) | (1n << BigInt(bits - 1)) | 1n;
        if (isProbablePrime(candidate)) return candidate;
    }
};

const modularInverse = (value, modulus) => {
    let oldR = value;
    let currentR = modulus;
    let oldT = 1n;
    let currentT = 0n;

    while (currentR !== 0n) {
        const quotient = oldR / currentR;
        [oldR, currentR] = [currentR, oldR - quotient * currentR];
        [oldT, currentT] = [currentT, oldT - quotient * currentT];
    }

    if (oldR !== 1n) {
        throw new Error("RSA public exponent has no modular inverse");
    }

    return ((oldT % modulus) + modulus) % modulus;
};

export const generateRsaKeyPair = ({ bits = 1024, keyId, version = 1 } = {}) => {
    if (!Number.isInteger(bits) || bits < 512 || bits % 2 !== 0) {
        throw new Error("RSA key size must be an even number of at least 512 bits");
    }

    let p;
    let q;
    let modulus;
    let totient;

    do {
        p = generatePrime(bits / 2);
        q = generatePrime(bits / 2);
        modulus = p * q;
        totient = (p - 1n) * (q - 1n);
    } while (
        p === q ||
        bitLength(modulus) !== bits ||
        gcd(PUBLIC_EXPONENT, totient) !== 1n
    );

    return {
        keyId: keyId || `rsa-${Date.now()}-${randomBytes(4).toString("hex")}`,
        version,
        createdAt: new Date().toISOString(),
        publicKey: {
            n: modulus.toString(),
            e: PUBLIC_EXPONENT.toString()
        },
        privateKey: {
            d: modularInverse(PUBLIC_EXPONENT, totient).toString()
        }
    };
};

const bytesToBigInt = (bytes) =>
    bytes.length === 0 ? 0n : BigInt(`0x${bytes.toString("hex")}`);

const bigintToBytes = (value) => {
    const hex = value.toString(16);
    const evenHex = hex.length % 2 === 0 ? hex : `0${hex}`;
    return Buffer.from(evenHex, "hex");
};

const bigintToFixedBytes = (value, length) => {
    const bytes = bigintToBytes(value);
    if (bytes.length > length) {
        throw new Error("RSA value is larger than its modulus encoding");
    }
    return Buffer.concat([Buffer.alloc(length - bytes.length), bytes]);
};

const maskGenerationFunction = (seed, length) => {
    const blocks = [];
    for (let counter = 0; counter < Math.ceil(length / 32); counter += 1) {
        const counterBytes = Buffer.alloc(4);
        counterBytes.writeUInt32BE(counter);
        blocks.push(sha256(Buffer.concat([seed, counterBytes])));
    }
    return Buffer.concat(blocks).subarray(0, length);
};

const xorBytes = (left, right) => {
    if (left.length !== right.length) {
        throw new Error("OAEP masks must have matching lengths");
    }
    const output = Buffer.alloc(left.length);
    for (let index = 0; index < left.length; index += 1) {
        output[index] = left[index] ^ right[index];
    }
    return output;
};

export const rsaOaepMaxPlaintextBytes = (modulus) =>
    Math.ceil(bitLength(BigInt(modulus)) / 8) - 2 * 32 - 2;

export const rsaOaepEncryptText = (text, key) => {
    if (typeof text !== "string") {
        throw new Error("RSA plaintext must be a string");
    }

    const modulus = BigInt(key.n);
    const encodedLength = Math.ceil(bitLength(modulus) / 8);
    const hashLength = 32;
    const message = Buffer.from(text, "utf8");
    const maxLength = encodedLength - 2 * hashLength - 2;
    if (maxLength < 0 || message.length > maxLength) {
        throw new Error(`RSA-OAEP plaintext exceeds ${Math.max(0, maxLength)} bytes`);
    }

    const dataBlock = Buffer.concat([
        sha256(Buffer.alloc(0)),
        Buffer.alloc(maxLength - message.length),
        Buffer.from([1]),
        message
    ]);
    const seed = randomBytes(hashLength);
    const maskedDataBlock = xorBytes(
        dataBlock,
        maskGenerationFunction(seed, encodedLength - hashLength - 1)
    );
    const maskedSeed = xorBytes(
        seed,
        maskGenerationFunction(maskedDataBlock, hashLength)
    );
    const encodedMessage = Buffer.concat([
        Buffer.from([0]),
        maskedSeed,
        maskedDataBlock
    ]);
    const messageInteger = bytesToBigInt(encodedMessage);
    if (messageInteger >= modulus) {
        throw new Error("RSA-OAEP encoded message is outside the modulus");
    }

    return bigintToFixedBytes(
        modularExponentiation(messageInteger, BigInt(key.e), modulus),
        encodedLength
    );
};

export const rsaOaepDecryptText = (ciphertext, key) => {
    const modulus = BigInt(key.n);
    const encodedLength = Math.ceil(bitLength(modulus) / 8);
    const hashLength = 32;
    if (
        !Buffer.isBuffer(ciphertext) ||
        ciphertext.length !== encodedLength ||
        encodedLength < 2 * hashLength + 2
    ) {
        throw new Error("Invalid RSA-OAEP ciphertext");
    }

    const encryptedInteger = bytesToBigInt(ciphertext);
    if (encryptedInteger >= modulus) {
        throw new Error("Invalid RSA-OAEP ciphertext");
    }

    const encodedMessage = bigintToFixedBytes(
        modularExponentiation(encryptedInteger, BigInt(key.d), modulus),
        encodedLength
    );
    if (encodedMessage[0] !== 0) {
        throw new Error("Invalid RSA-OAEP ciphertext");
    }

    const maskedSeed = encodedMessage.subarray(1, hashLength + 1);
    const maskedDataBlock = encodedMessage.subarray(hashLength + 1);
    const seed = xorBytes(
        maskedSeed,
        maskGenerationFunction(maskedDataBlock, hashLength)
    );
    const dataBlock = xorBytes(
        maskedDataBlock,
        maskGenerationFunction(seed, encodedLength - hashLength - 1)
    );

    const expectedLabelHash = sha256(Buffer.alloc(0));
    let labelHashDifference = 0;
    for (let index = 0; index < hashLength; index += 1) {
        labelHashDifference |= dataBlock[index] ^ expectedLabelHash[index];
    }
    if (labelHashDifference !== 0) {
        throw new Error("Invalid RSA-OAEP ciphertext");
    }

    let delimiter = hashLength;
    while (delimiter < dataBlock.length && dataBlock[delimiter] === 0) {
        delimiter += 1;
    }
    if (delimiter >= dataBlock.length || dataBlock[delimiter] !== 1) {
        throw new Error("Invalid RSA-OAEP ciphertext");
    }

    const message = dataBlock.subarray(delimiter + 1);
    const text = message.toString("utf8");
    if (!Buffer.from(text, "utf8").equals(message)) {
        throw new Error("RSA plaintext is not valid UTF-8");
    }
    return text;
};

export const rsaEncryptText = (text, key) => {
    if (typeof text !== "string") {
        throw new Error("RSA plaintext must be a string");
    }

    const modulus = BigInt(key.n);
    const exponent = BigInt(key.e);
    const bytes = Buffer.from(text, "utf8");
    const blockBytes = Math.floor((bitLength(modulus) - 1) / 8) - 1;

    if (blockBytes < 1) {
        throw new Error("RSA modulus is too small for block encoding");
    }
    if (bytes.length > MAX_PLAINTEXT_BYTES) {
        throw new Error("RSA plaintext is too large");
    }

    const blocks = [];
    for (let offset = 0; offset < bytes.length; offset += blockBytes) {
        const chunk = bytes.subarray(offset, offset + blockBytes);
        const encoded = Buffer.concat([Buffer.from([1]), chunk]);
        const encrypted = modularExponentiation(
            bytesToBigInt(encoded),
            exponent,
            modulus
        );
        blocks.push(encrypted.toString());
    }

    return {
        keyId: key.keyId,
        byteLength: bytes.length,
        blocks
    };
};

export const rsaDecryptText = (ciphertext, key) => {
    if (
        !ciphertext ||
        typeof ciphertext.keyId !== "string" ||
        ciphertext.keyId !== key.keyId ||
        !Number.isSafeInteger(ciphertext.byteLength) ||
        ciphertext.byteLength < 0 ||
        ciphertext.byteLength > MAX_PLAINTEXT_BYTES ||
        !Array.isArray(ciphertext.blocks)
    ) {
        throw new Error("Invalid RSA ciphertext");
    }

    const modulus = BigInt(key.n);
    const exponent = BigInt(key.d);
    const blockBytes = Math.floor((bitLength(modulus) - 1) / 8) - 1;
    if (blockBytes < 1) {
        throw new Error("RSA modulus is too small for block encoding");
    }
    const expectedBlockCount = Math.ceil(ciphertext.byteLength / blockBytes);

    if (ciphertext.blocks.length !== expectedBlockCount) {
        throw new Error("Invalid RSA ciphertext block count");
    }

    const plaintextBlocks = [];
    for (let index = 0; index < ciphertext.blocks.length; index += 1) {
        const encodedBlock = ciphertext.blocks[index];
        if (
            typeof encodedBlock !== "string" ||
            !/^(0|[1-9]\d*)$/.test(encodedBlock)
        ) {
            throw new Error("Invalid RSA ciphertext block");
        }

        const encrypted = BigInt(encodedBlock);
        if (encrypted >= modulus) {
            throw new Error("RSA ciphertext block is outside the modulus");
        }

        const decoded = bigintToBytes(
            modularExponentiation(encrypted, exponent, modulus)
        );
        if (decoded[0] !== 1) {
            throw new Error("RSA ciphertext block encoding is invalid");
        }

        const chunk = decoded.subarray(1);
        const expectedBytes =
            index === ciphertext.blocks.length - 1
                ? ciphertext.byteLength - blockBytes * index
                : blockBytes;
        if (chunk.length !== expectedBytes) {
            throw new Error("RSA ciphertext block length is invalid");
        }
        plaintextBlocks.push(chunk);
    }

    const plaintext = Buffer.concat(plaintextBlocks);
    if (plaintext.length !== ciphertext.byteLength) {
        throw new Error("RSA ciphertext length does not match");
    }

    const text = plaintext.toString("utf8");
    if (!Buffer.from(text, "utf8").equals(plaintext)) {
        throw new Error("RSA plaintext is not valid UTF-8");
    }

    return text;
};
