import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import {
    createUserDataLookup,
    decryptKeyringFromStorage,
    decryptUserFieldWithKeyring,
    encryptKeyringForStorage,
    encryptUserFieldWithKey,
    generateUserDataKeyring
} from "../services/userDataCrypto.js";

test("RSA-OAEP encrypts and decrypts user profile fields", () => {
    const keyring = generateUserDataKeyring({ modulusLength: 2048 });
    const key = keyring.keys[0];
    const original = "Zoë Example";
    const encrypted = encryptUserFieldWithKey("username", original, key);

    assert.notEqual(encrypted, original);
    assert.equal(
        decryptUserFieldWithKeyring("username", encrypted, keyring),
        original
    );
});

test("HMAC lookup indexes normalize email while preserving username case", () => {
    const key = randomBytes(32);

    assert.equal(
        createUserDataLookup("email", "User@Example.com", key),
        createUserDataLookup("email", " user@example.COM ", key)
    );
    assert.notEqual(
        createUserDataLookup("username", "User", key),
        createUserDataLookup("username", "user", key)
    );
});

test("the MongoDB keyring is authenticated-encrypted with the external master key", () => {
    const keyring = generateUserDataKeyring({ modulusLength: 2048 });
    const masterKey = randomBytes(32);
    const wrapped = encryptKeyringForStorage(keyring, masterKey);
    const changedCiphertext = Buffer.from(wrapped.ciphertext, "base64");
    changedCiphertext[0] ^= 1;

    assert.ok(!JSON.stringify(wrapped).includes(keyring.keys[0].privateKey));
    assert.deepEqual(decryptKeyringFromStorage(wrapped, masterKey), keyring);
    assert.throws(
        () =>
            decryptKeyringFromStorage(
                { ...wrapped, ciphertext: changedCiphertext.toString("base64") },
                masterKey
            ),
        /Unable to decrypt/
    );
});
