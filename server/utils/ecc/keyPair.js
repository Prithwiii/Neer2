// randomBytes is the only built-in crypto function used by the ECC code. It
// reads operating-system entropy, which cannot be replaced safely by hand.
import { randomBytes } from "node:crypto";
import { FIELD_BYTES, P256 } from "./p256.js";
import { bigintToFieldBytes, validatePoint } from "./point.js";
import { multiplyBasePoint } from "./scalarMultiply.js";

const HEX_VALUE = /^[0-9a-f]{64}$/;

// Rejection sampling gives a uniform scalar in [1, n - 1] without modulo bias.
const randomScalar = () => {
    let scalar;
    do {
        scalar = BigInt(`0x${randomBytes(FIELD_BYTES).toString("hex")}`);
    } while (scalar === 0n || scalar >= P256.n);
    return scalar;
};

const toHex = (value) => bigintToFieldBytes(value).toString("hex");

export const parsePrivateKey = (privateKey) => {
    if (typeof privateKey?.d !== "string" || !HEX_VALUE.test(privateKey.d)) {
        throw new Error("Invalid P-256 private key");
    }
    const scalar = BigInt(`0x${privateKey.d}`);
    if (scalar === 0n || scalar >= P256.n) {
        throw new Error("Invalid P-256 private key");
    }
    return scalar;
};

export const parsePublicKey = (publicKey) => {
    if (
        typeof publicKey?.x !== "string" ||
        typeof publicKey?.y !== "string" ||
        !HEX_VALUE.test(publicKey.x) ||
        !HEX_VALUE.test(publicKey.y)
    ) {
        throw new Error("Invalid P-256 public key");
    }
    return validatePoint({
        x: BigInt(`0x${publicKey.x}`),
        y: BigInt(`0x${publicKey.y}`)
    });
};

export const derivePublicKey = (privateKey) => {
    const point = multiplyBasePoint(parsePrivateKey(privateKey));
    return { x: toHex(point.x), y: toHex(point.y) };
};

export const generateEccKeyPair = ({ keyId, version = 1 } = {}) => {
    const privateKey = { d: toHex(randomScalar()) };

    return {
        keyId: keyId || `ecc-${Date.now()}-${randomBytes(4).toString("hex")}`,
        version,
        createdAt: new Date().toISOString(),
        publicKey: derivePublicKey(privateKey),
        privateKey
    };
};
