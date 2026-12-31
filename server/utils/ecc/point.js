import { inverseMod, mod } from "./field.js";
import { FIELD_BYTES, P256 } from "./p256.js";

// Points are { x, y } BigInts. The point at infinity, which acts as zero in
// point addition, is null.

export const POINT_BYTES = 1 + 2 * FIELD_BYTES;

// Adds two points on y^2 = x^3 + ax + b (mod p). Also handles doubling.
export const pointAdd = (P, Q, a, p) => {
    if (P === null) return Q;
    if (Q === null) return P;

    const { x: x1, y: y1 } = P;
    const { x: x2, y: y2 } = Q;

    // Vertical reflections: P + (-P) is the point at infinity.
    if (x1 === x2 && mod(y1 + y2, p) === 0n) return null;

    // Slope of the line through P and Q, or of the tangent when P = Q.
    const m =
        x1 === x2 && y1 === y2
            ? mod((3n * x1 * x1 + a) * inverseMod(2n * y1, p), p)
            : mod((y2 - y1) * inverseMod(x2 - x1, p), p);

    const x = mod(m * m - x1 - x2, p);
    const y = mod(m * (x1 - x) - y1, p);
    return { x, y };
};

export const isOnCurve = (point) => {
    if (!point || typeof point.x !== "bigint" || typeof point.y !== "bigint") {
        return false;
    }
    const { x, y } = point;
    const { a, b, p } = P256;
    if (x < 0n || x >= p || y < 0n || y >= p) return false;

    return mod(y * y - (x * x * x + a * x + b), p) === 0n;
};

// Rejecting off-curve points prevents invalid-curve attacks. P-256 has
// cofactor 1, so every valid point other than infinity has order n and no
// separate subgroup check is needed.
export const validatePoint = (point) => {
    if (!isOnCurve(point)) {
        throw new Error("Point is not a valid P-256 public key");
    }
    return point;
};

export const bigintToFieldBytes = (value) =>
    Buffer.from(value.toString(16).padStart(FIELD_BYTES * 2, "0"), "hex");

// SEC 1 uncompressed encoding: 0x04 || x || y.
export const encodePoint = (point) => {
    validatePoint(point);
    return Buffer.concat([
        Buffer.from([4]),
        bigintToFieldBytes(point.x),
        bigintToFieldBytes(point.y)
    ]);
};

export const decodePoint = (bytes) => {
    if (
        !Buffer.isBuffer(bytes) ||
        bytes.length !== POINT_BYTES ||
        bytes[0] !== 4
    ) {
        throw new Error("Invalid P-256 point encoding");
    }
    return validatePoint({
        x: BigInt(`0x${bytes.toString("hex", 1, 1 + FIELD_BYTES)}`),
        y: BigInt(`0x${bytes.toString("hex", 1 + FIELD_BYTES)}`)
    });
};
