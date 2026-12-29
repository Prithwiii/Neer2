import test from "node:test";
import assert from "node:assert/strict";

import {
    addKeyVersion,
    decryptKeyringFromStorage,
    encryptKeyringForStorage
} from "../services/keyManagement.js";
import {
    generateRsaKeyPair,
    rsaDecryptText,
    rsaEncryptText
} from "../utils/rsa.js";

test("RSA blocks round-trip long UTF-8 text", () => {
    const pair = generateRsaKeyPair({ bits: 512, keyId: "test-v1" });
    const original = "家族の費用🙂 café — नमस्ते\n".repeat(220);
    const ciphertext = rsaEncryptText(original, {
        ...pair.publicKey,
        keyId: pair.keyId
    });

    assert.ok(ciphertext.blocks.length > 1);
    assert.equal(
        rsaDecryptText(ciphertext, {
            ...pair.publicKey,
            ...pair.privateKey,
            keyId: pair.keyId
        }),
        original
    );
});

test("RSA decryption rejects tampered and malformed ciphertext", () => {
    const pair = generateRsaKeyPair({ bits: 512, keyId: "invalid-test" });
    const key = {
        ...pair.publicKey,
        ...pair.privateKey,
        keyId: pair.keyId
    };
    const ciphertext = rsaEncryptText("tamper check", {
        ...pair.publicKey,
        keyId: pair.keyId
    });

    assert.throws(
        () =>
            rsaDecryptText(
                { ...ciphertext, blocks: [key.n] },
                key
            ),
        /outside the modulus/
    );
    assert.throws(
        () =>
            rsaDecryptText(
                { ...ciphertext, blocks: ["0"] },
                key
            ),
        /block encoding is invalid/
    );
    assert.throws(
        () =>
            rsaDecryptText(
                { ...ciphertext, byteLength: ciphertext.byteLength + 100 },
                key
            ),
        /block count/
    );
    assert.throws(
        () =>
            rsaDecryptText(
                { ...ciphertext, keyId: "unknown-version" },
                key
            ),
        /Invalid RSA ciphertext/
    );
});

test("key rotation activates a new version while retaining old private keys", () => {
    const first = generateRsaKeyPair({ bits: 512, keyId: "rsa-v1" });
    const oldCiphertext = rsaEncryptText("before rotation", {
        ...first.publicKey,
        keyId: first.keyId
    });

    test("the MongoDB keyring payload is RSA-encrypted with a separate root key", () => {
        const root = generateRsaKeyPair({ bits: 512, keyId: "root-wrap-v1" });
        const feature = generateRsaKeyPair({ bits: 512, keyId: "feature-v1" });
        const featureKeyring = {
            activeKeyId: feature.keyId,
            keys: [feature]
        };
        const rootKeyring = {
            activeKeyId: root.keyId,
            keys: [root]
        };

        const stored = encryptKeyringForStorage(featureKeyring, rootKeyring);
        const storedJson = JSON.stringify(stored);

        assert.equal(stored.algorithm, "RSA-TEXTBOOK-KEYRING-V1");
        assert.ok(!storedJson.includes(feature.privateKey.d));
        assert.deepEqual(
            decryptKeyringFromStorage(stored, rootKeyring),
            featureKeyring
        );
    });

    test("root-key rotation can read old keyring ciphertext and write under the new root", () => {
        const oldRoot = generateRsaKeyPair({ bits: 512, keyId: "root-old" });
        const newRoot = generateRsaKeyPair({ bits: 512, keyId: "root-new" });
        const feature = generateRsaKeyPair({ bits: 512, keyId: "feature-data" });
        const featureKeyring = {
            activeKeyId: feature.keyId,
            keys: [feature]
        };
        const oldRootRing = {
            activeKeyId: oldRoot.keyId,
            keys: [oldRoot]
        };
        const duringRotation = {
            activeKeyId: newRoot.keyId,
            keys: [oldRoot, newRoot]
        };
        const before = encryptKeyringForStorage(featureKeyring, oldRootRing);
        const recovered = decryptKeyringFromStorage(before, duringRotation);
        const after = encryptKeyringForStorage(recovered, duringRotation);

        assert.equal(before.keyId, oldRoot.keyId);
        assert.equal(after.keyId, newRoot.keyId);
        assert.deepEqual(
            decryptKeyringFromStorage(after, duringRotation),
            featureKeyring
        );
    });
    const keyring = addKeyVersion(
        { activeKeyId: first.keyId, keys: [first] },
        generateRsaKeyPair({ bits: 512, keyId: "rsa-v2" })
    );
    const active = keyring.keys.find(
        (key) => key.keyId === keyring.activeKeyId
    );
    const newCiphertext = rsaEncryptText("after rotation", {
        ...active.publicKey,
        keyId: active.keyId
    });

    assert.equal(active.version, 2);
    assert.equal(keyring.keys.length, 2);
    assert.equal(
        rsaDecryptText(oldCiphertext, {
            ...keyring.keys[0].publicKey,
            ...keyring.keys[0].privateKey,
            keyId: keyring.keys[0].keyId
        }),
        "before rotation"
    );
    assert.equal(
        rsaDecryptText(newCiphertext, {
            ...active.publicKey,
            ...active.privateKey,
            keyId: active.keyId
        }),
        "after rotation"
    );
});
