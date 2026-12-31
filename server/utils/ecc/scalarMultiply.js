import { P256 } from "./p256.js";
import { pointAdd } from "./point.js";

// Double-and-add: reads k in binary from the lowest bit. Q doubles every step
// (P, 2P, 4P, ...) and is added to R whenever the current bit is 1.
// The number of additions depends on k, so this is not constant-time.
export const scalarMult = (k, P, a, p) => {
    if (typeof k !== "bigint" || k < 0n) {
        throw new Error("Scalar must be a non-negative BigInt");
    }

    let R = null;
    let Q = P;

    while (k > 0n) {
        if (k & 1n) {
            R = pointAdd(R, Q, a, p);
        }
        Q = pointAdd(Q, Q, a, p);
        k >>= 1n;
    }

    return R;
};

export const multiplyBasePoint = (k) => scalarMult(k, P256.G, P256.a, P256.p);
