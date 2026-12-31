// Finite-field helpers modulo a prime, on BigInt values.
// BigInt operations are not constant-time; this is for coursework only.

// JavaScript's % can return a negative number, so bring it back to 0..p-1.
export const mod = (value, p) => {
    const remainder = value % p;
    return remainder < 0n ? remainder + p : remainder;
};

// Finds x with k * x = 1 (mod p), using the extended Euclidean algorithm.
// "Dividing by k" in modular arithmetic means multiplying by this value.
export const inverseMod = (k, p) => {
    let [oldR, r] = [mod(k, p), p];
    let [oldS, s] = [1n, 0n];

    while (r !== 0n) {
        const quotient = oldR / r;
        [oldR, r] = [r, oldR - quotient * r];
        [oldS, s] = [s, oldS - quotient * s];
    }

    if (oldR !== 1n) {
        throw new Error("Value has no inverse modulo p");
    }
    return mod(oldS, p);
};
