import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const BASE32_VALUES = new Map(
    [...BASE32_ALPHABET].map((character, index) => [character, index])
);
const TOTP_PERIOD_SECONDS = 30;
const TOTP_DIGITS = 6;

export const encodeBase32 = (buffer) => {
    let bits = 0;
    let value = 0;
    let encoded = "";

    for (const byte of buffer) {
        value = (value << 8) | byte;
        bits += 8;
        while (bits >= 5) {
            bits -= 5;
            encoded += BASE32_ALPHABET[(value >> bits) & 31];
        }
        value &= (1 << bits) - 1;
    }

    if (bits > 0) {
        encoded += BASE32_ALPHABET[(value << (5 - bits)) & 31];
    }
    return encoded;
};

export const decodeBase32 = (secret) => {
    if (typeof secret !== "string") {
        throw new TypeError("TOTP secret must be a Base32 string");
    }

    const normalized = secret.toUpperCase();
    if (!/^[A-Z2-7]+={0,6}$/.test(normalized)) {
        throw new Error("TOTP secret is not valid Base32");
    }
    const unpadded = normalized.replace(/=+$/, "");
    let bits = 0;
    let value = 0;
    const bytes = [];

    for (const character of unpadded) {
        const digit = BASE32_VALUES.get(character);
        if (digit === undefined) {
            throw new Error("TOTP secret is not valid Base32");
        }
        value = (value << 5) | digit;
        bits += 5;
        if (bits >= 8) {
            bits -= 8;
            bytes.push((value >> bits) & 0xff);
        }
        value &= (1 << bits) - 1;
    }

    if (bits > 0 && (value & ((1 << bits) - 1)) !== 0) {
        throw new Error("TOTP secret is not valid Base32");
    }
    return Buffer.from(bytes);
};

export const generateTotpSecret = () => encodeBase32(randomBytes(20));

export const generateTotp = (
    secret,
    { time = Date.now(), period = TOTP_PERIOD_SECONDS, digits = TOTP_DIGITS } = {}
) => {
    if (!Number.isInteger(digits) || digits < 6 || digits > 8) {
        throw new RangeError("TOTP digits must be between 6 and 8");
    }
    if (!Number.isFinite(time) || time < 0 || !Number.isInteger(period) || period < 1) {
        throw new RangeError("Invalid TOTP time or period");
    }

    const counter = BigInt(Math.floor(time / 1000 / period));
    const counterBuffer = Buffer.alloc(8);
    counterBuffer.writeBigUInt64BE(counter);
    const digest = createHmac("sha1", decodeBase32(secret))
        .update(counterBuffer)
        .digest();
    const offset = digest[digest.length - 1] & 0x0f;
    const truncated =
        ((digest[offset] & 0x7f) << 24)
        | ((digest[offset + 1] & 0xff) << 16)
        | ((digest[offset + 2] & 0xff) << 8)
        | (digest[offset + 3] & 0xff);
    return String(truncated % (10 ** digits)).padStart(digits, "0");
};

export const verifyTotp = (
    secret,
    code,
    { time = Date.now(), window = 1, period = TOTP_PERIOD_SECONDS } = {}
) => {
    if (typeof code !== "string" || !/^\d{6}$/.test(code)) return null;
    if (!Number.isInteger(window) || window < 0 || window > 10) {
        throw new RangeError("Invalid TOTP verification window");
    }

    const submitted = Buffer.from(code);
    const currentStep = Math.floor(time / 1000 / period);
    for (let offset = -window; offset <= window; offset += 1) {
        const step = currentStep + offset;
        if (step < 0) continue;
        const expected = Buffer.from(
            generateTotp(secret, { time: step * period * 1000, period })
        );
        if (timingSafeEqual(submitted, expected)) return step;
    }
    return null;
};

export const createTotpUri = (secret, accountName, issuer = "NEER") => {
    const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(accountName)}`;
    const parameters = new URLSearchParams({
        secret,
        issuer,
        algorithm: "SHA1",
        digits: String(TOTP_DIGITS),
        period: String(TOTP_PERIOD_SECONDS)
    });
    return `otpauth://totp/${label}?${parameters.toString()}`;
};

