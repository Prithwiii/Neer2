import test from "node:test";
import assert from "node:assert/strict";
import { eciesDecryptText } from "../utils/ecc/decrypt.js";
import { MAX_PLAINTEXT_BYTES, eciesEncryptText } from "../utils/ecc/encrypt.js";
import { x963Kdf } from "../utils/ecc/kdf.js";
import { generateEccKeyPair } from "../utils/ecc/keyPair.js";

const pair = generateEccKeyPair({ keyId: "test-v1" });
const publicKey = { keyId: pair.keyId, ...pair.publicKey };
const privateKey = { keyId: pair.keyId, ...pair.privateKey };
const INVALID = /^Error: Invalid ECIES ciphertext$/;

const flipBit = (base64, index = 0) => {
    const bytes = Buffer.from(base64, "base64");
    bytes[index] ^= 1;
    return bytes.toString("base64");
};

test("X9.63 KDF matches the NIST CAVS SHA-256 vector", () => {
    const secret = Buffer.from(
        "96c05619d56c328ab95fe84b18264b08725b85e33fd34f08",
        "hex"
    );
    assert.equal(
        x963Kdf(secret, 16).toString("hex"),
        "443024c3dae66b95e6f5670601558f71"
    );
});

test("ECIES round-trips empty, Unicode and multi-block text", () => {
    for (const text of ["", "a", "বাসা 10-A 🙂 café\n", "x".repeat(32), "y".repeat(100_000)]) {
        assert.equal(
            eciesDecryptText(eciesEncryptText(text, publicKey), privateKey),
            text
        );
    }
});

test("ECIES enforces its plaintext limit", () => {
    const largest = "z".repeat(MAX_PLAINTEXT_BYTES);
    assert.equal(
        eciesDecryptText(eciesEncryptText(largest, publicKey), privateKey),
        largest
    );
    assert.throws(() => eciesEncryptText(`${largest}z`, publicKey), /exceeds/);
});

// Made by a separate Python implementation using OpenSSL for the ECDH step.
test("ECIES decrypts an independently generated vector", () => {
    const encrypted = {
        algorithm: "ECIES-P256-X963SHA256-XOR-HMACSHA256-V1",
        keyId: "vector-v1",
        ephemeralPublicKey:
            "BF4kdhO6jtAcpH/+A2BG7fpZZRfbZ9BOeInivTs5eH3akIfWJq9/BxNTp/tyGWiNOyWbAWk/Mi6H3+WA3ug/ACc=",
        ciphertext:
            "kI/uWNldTXnRhrtjALbaflJ22z2QOKR15DjAqLVIO52hyJFjslDcoSWUEPPaqCGX98M6r+kvYbsdFuiRHGc=",
        tag: "OmheV1rAd6HtMTQIjAE/VFBrqwWRCK4n5KEp7X/1J4E="
    };
    assert.equal(
        eciesDecryptText(
            encrypted,
            {
                keyId: "vector-v1",
                d: "c9afa9d845ba75166b5c215767b1d6934e50c3db36e89b127b8a622b120f6721"
            },
            "househelp:1"
        ),
        "Flat 10-A, মোবাইল 01700000000 - ECIES known answer"
    );
});

test("encrypting the same text twice gives different packages", () => {
    const first = eciesEncryptText("same", publicKey);
    const second = eciesEncryptText("same", publicKey);
    assert.notEqual(first.ephemeralPublicKey, second.ephemeralPublicKey);
    assert.notEqual(first.ciphertext, second.ciphertext);
});

test("modified packages are rejected", () => {
    const encrypted = eciesEncryptText("mobile 01700000000", publicKey, "record:1");
    const other = eciesEncryptText("something else", publicKey, "record:1");
    const changes = [
        { ciphertext: flipBit(encrypted.ciphertext) },
        { ciphertext: "" },
        { tag: flipBit(encrypted.tag, 31) },
        { tag: "" },
        { tag: other.tag },
        { ephemeralPublicKey: flipBit(encrypted.ephemeralPublicKey, 64) },
        { ephemeralPublicKey: other.ephemeralPublicKey },
        { keyId: "test-v2" },
        { algorithm: "ECIES-OTHER" },
        { ciphertext: `${encrypted.ciphertext}!` },
        { ciphertext: undefined },
        { tag: 5 }
    ];

    assert.equal(
        eciesDecryptText(encrypted, privateKey, "record:1"),
        "mobile 01700000000"
    );
    for (const change of changes) {
        assert.throws(
            () => eciesDecryptText({ ...encrypted, ...change }, privateKey, "record:1"),
            INVALID,
            JSON.stringify(change)
        );
    }
    for (const value of [null, undefined, "text", {}]) {
        assert.throws(() => eciesDecryptText(value, privateKey), INVALID);
    }
});

test("a package cannot be moved to another record", () => {
    const encrypted = eciesEncryptText("private", publicKey, "record:1");
    assert.throws(() => eciesDecryptText(encrypted, privateKey, "record:2"), INVALID);
    assert.throws(() => eciesDecryptText(encrypted, privateKey), INVALID);
});

test("the wrong private key is rejected", () => {
    const encrypted = eciesEncryptText("private", publicKey);
    const wrong = generateEccKeyPair({ keyId: pair.keyId });
    assert.throws(
        () => eciesDecryptText(encrypted, { keyId: wrong.keyId, ...wrong.privateKey }),
        INVALID
    );
});

test("invalid encryption inputs are rejected", () => {
    assert.throws(() => eciesEncryptText(42, publicKey), /string/);
    assert.throws(() => eciesEncryptText("\ud800", publicKey), /Unicode/);
    assert.throws(() => eciesEncryptText("text", pair.publicKey), /key ID/);
    assert.throws(
        () => eciesEncryptText("text", { ...publicKey, y: publicKey.x }),
        /public key/
    );
});
