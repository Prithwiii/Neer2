import test from "node:test";
import assert from "node:assert/strict";
import { computeSharedSecret } from "../utils/ecc/ecdh.js";
import { derivePublicKey, generateEccKeyPair, parsePublicKey } from "../utils/ecc/keyPair.js";
import { inverseMod, mod } from "../utils/ecc/field.js";
import { P256 } from "../utils/ecc/p256.js";
import {
    decodePoint,
    encodePoint,
    isOnCurve,
    pointAdd
} from "../utils/ecc/point.js";
import { multiplyBasePoint, scalarMult } from "../utils/ecc/scalarMultiply.js";

const { a, p, n, G } = P256;
const add = (left, right) => pointAdd(left, right, a, p);
const negate = (point) => ({ x: point.x, y: mod(-point.y, p) });

// Published P-256 point multiplication vectors: [k, x, y] for k * G.
const BASE_POINT_VECTORS = [
    [
        2n,
        0x7cf27b188d034f7e8a52380304b51ac3c08969e277f21b35a60b48fc47669978n,
        0x07775510db8ed040293d9ac69f7430dbba7dade63ce982299e04b79d227873d1n
    ],
    [
        3n,
        0x5ecbe4d1a6330a44c8f7ef951d4bf165e6c6b721efada985fb41661bc6e7fd6cn,
        0x8734640c4998ff7e374b06ce1a64a2ecd82ab036384fb83d9a79b127a27d5032n
    ],
    [
        112233445566778899n,
        0x339150844ec15234807fe862a86be77977dbfb3ae3d96f4c22795513aeaab82fn,
        0xb1c14ddfdc8ec1b2583f51e85a5eb3a155840f2034730e9b5ada38b674336a21n
    ]
];

test("modular helpers invert and wrap correctly", () => {
    assert.equal(mod(-1n, 17n), 16n);
    assert.equal(inverseMod(2n, 17n), 9n);
    for (const value of [1n, 2n, p - 1n, G.x, -5n]) {
        assert.equal(mod(value * inverseMod(value, p), p), 1n);
    }
    assert.throws(() => inverseMod(0n, p), /no inverse/);
});

// y^2 = x^3 + 2x + 2 (mod 17), base point (5, 1), order 19.
test("point functions match a small curve worked by hand", () => {
    const base = { x: 5n, y: 1n };
    const multiply = (k, point = base) => scalarMult(k, point, 2n, 17n);

    assert.deepEqual(multiply(2n), { x: 6n, y: 3n });
    assert.deepEqual(multiply(3n), { x: 10n, y: 6n });
    assert.deepEqual(multiply(3n, multiply(6n)), { x: 5n, y: 16n });
    assert.deepEqual(multiply(6n, multiply(3n)), { x: 5n, y: 16n });
    assert.equal(multiply(19n), null);
});

test("scalar multiplication matches published P-256 vectors", () => {
    assert.ok(isOnCurve(P256.G));
    assert.deepEqual(multiplyBasePoint(1n), { ...P256.G });
    for (const [k, x, y] of BASE_POINT_VECTORS) {
        assert.deepEqual(multiplyBasePoint(k), { x, y });
    }
});

test("the base point has order n", () => {
    assert.equal(multiplyBasePoint(0n), null);
    assert.equal(multiplyBasePoint(P256.n), null);
    assert.deepEqual(multiplyBasePoint(P256.n - 1n), negate(G));
});

test("points follow the group laws", () => {
    const P = multiplyBasePoint(1234567n);
    const Q = multiplyBasePoint(7654321n);
    const R = multiplyBasePoint(n - 99n);

    assert.deepEqual(add(P, Q), add(Q, P));
    assert.deepEqual(add(add(P, Q), R), add(P, add(Q, R)));
    assert.deepEqual(add(P, P), multiplyBasePoint(2n * 1234567n));
    assert.deepEqual(add(P, null), P);
    assert.deepEqual(add(null, P), P);
    assert.equal(add(P, negate(P)), null);
    assert.deepEqual(add(P, Q), multiplyBasePoint(1234567n + 7654321n));
    assert.deepEqual(scalarMult(5n, P, a, p), multiplyBasePoint(5n * 1234567n));
});

test("ECDH matches the NIST CAVS P-256 vector", () => {
    const privateKey = {
        d: "7d7dc5f71eb29ddaf80d6214632eeae03d9058af1fb6d22ed80badb62bc1a534"
    };
    const peerPublicKey = {
        x: "700c48f77f56584c5cc632ca65640db91b6bacce3a4df6b42ce7cc838833d287",
        y: "db71e509e3fd9b060ddb20ba5c51dcc5948d46fbf640dfe0441782cab85fa4ac"
    };

    assert.deepEqual(derivePublicKey(privateKey), {
        x: "ead218590119e8876b29146ff89ca61770c4edbbf97d38ce385ed281d8a6b230",
        y: "28af61281fd35e2fa7002523acc85a429cb06ee6648325389f59edfce1405141"
    });
    assert.equal(
        computeSharedSecret(privateKey, peerPublicKey).toString("hex"),
        "46fc62106420ff012e54a434fbdd2d25ccc5852060561e68040dd7778997bd7b"
    );
});

test("generated key pairs are consistent and agree on a shared secret", () => {
    const alice = generateEccKeyPair({ keyId: "alice" });
    const bob = generateEccKeyPair({ keyId: "bob" });

    assert.ok(isOnCurve(parsePublicKey(alice.publicKey)));
    assert.deepEqual(derivePublicKey(alice.privateKey), alice.publicKey);
    assert.notEqual(alice.privateKey.d, bob.privateKey.d);
    assert.deepEqual(
        computeSharedSecret(alice.privateKey, bob.publicKey),
        computeSharedSecret(bob.privateKey, alice.publicKey)
    );
});

test("invalid keys and points are rejected", () => {
    const { publicKey, privateKey } = generateEccKeyPair();
    const zero = "0".repeat(64);
    const badPrivateKeys = [
        undefined,
        {},
        { d: zero },
        { d: P256.n.toString(16) },
        { d: "f".repeat(64) },
        { d: "abc" },
        { d: "z".repeat(64) }
    ];
    const badPublicKeys = [
        undefined,
        {},
        { x: zero, y: zero },
        { x: publicKey.x, y: publicKey.x },
        { x: P256.p.toString(16), y: publicKey.y },
        { x: publicKey.x }
    ];

    for (const key of badPrivateKeys) {
        assert.throws(() => computeSharedSecret(key, publicKey), /private key/);
    }
    for (const key of badPublicKeys) {
        assert.throws(() => computeSharedSecret(privateKey, key), /public key/);
    }

    const encoded = encodePoint(P256.G);
    assert.deepEqual(decodePoint(encoded), { ...P256.G });
    assert.throws(() => decodePoint(encoded.subarray(1)), /encoding/);
    assert.throws(() => decodePoint(Buffer.from([0])), /encoding/);
    assert.throws(() => scalarMult(-1n, G, a, p), /Scalar/);
});
