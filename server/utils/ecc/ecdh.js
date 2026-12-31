import { parsePrivateKey, parsePublicKey } from "./keyPair.js";
import { P256 } from "./p256.js";
import { bigintToFieldBytes } from "./point.js";
import { scalarMult } from "./scalarMultiply.js";

// Both sides reach the same point: a * (b * G) = b * (a * G).
// The shared secret is that point's x-coordinate, as in SEC 1 and SP 800-56A.
// It is not used as a key directly; it always goes through the KDF.
export const computeSharedSecret = (privateKey, publicKey) => {
    const sharedPoint = scalarMult(
        parsePrivateKey(privateKey),
        parsePublicKey(publicKey),
        P256.a,
        P256.p
    );
    if (sharedPoint === null) {
        throw new Error("ECDH produced the point at infinity");
    }
    return bigintToFieldBytes(sharedPoint.x);
};
