import test from "node:test";
import assert from "node:assert/strict";
import {
    decryptKeyringFromStorage,
    decryptUserFieldWithKeyring,
    encryptKeyringForStorage,
    encryptUserFieldWithKey,
    generateUserDataKeyring
} from "../services/userDataCrypto.js";
import { generateRsaKeyPair } from "../utils/rsa.js";

test("custom RSA-OAEP encrypts and decrypts user profile fields", () => {
    const keyring = generateUserDataKeyring({ modulusLength: 1024 });
    const key = keyring.keys[0];
    const original = "Zoë Example";
    const encrypted = encryptUserFieldWithKey("username", original, key);

    assert.match(encrypted, /^RSA-OAEP-CUSTOM\$1\$/);
    assert.notEqual(encrypted, original);
    assert.equal(
        decryptUserFieldWithKeyring("username", encrypted, keyring),
        original
    );

    const [, , keyId, encodedCiphertext] = encrypted.split("$");
    const tampered = Buffer.from(encodedCiphertext, "base64");
    tampered[tampered.length - 1] ^= 1;
    assert.throws(
        () =>
            decryptUserFieldWithKeyring(
                "username",
                `RSA-OAEP-CUSTOM$1$${keyId}$${tampered.toString("base64")}`,
                keyring
            ),
        /Unable to decrypt/
    );
});

test("custom RSA-OAEP encrypts and decrypts authenticator secrets", () => {
    const keyring = generateUserDataKeyring({ modulusLength: 1024 });
    const key = keyring.keys[0];
    const original = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";
    const encrypted = encryptUserFieldWithKey("totpSecret", original, key);

    assert.notEqual(encrypted, original);
    assert.equal(
        decryptUserFieldWithKeyring("totpSecret", encrypted, keyring),
        original
    );
});

test("profile fields exceeding the RSA-OAEP size limit are rejected", () => {
    const keyring = generateUserDataKeyring({ modulusLength: 1024 });
    const key = keyring.keys[0];

    assert.throws(
        () => encryptUserFieldWithKey("username", "a".repeat(63), key),
        /62 bytes or fewer/
    );
});

test("user keyring is RSA-wrapped with the feature root key and round-trips", () => {
    const userKeyring = generateUserDataKeyring({ modulusLength: 1024 });
    const rootPair = generateRsaKeyPair({ bits: 1024, keyId: "test-root" });
    const rootKeyring = {
        activeKeyId: rootPair.keyId,
        keys: [rootPair]
    };
    const wrapped = encryptKeyringForStorage(userKeyring, rootKeyring);

    assert.equal(wrapped.algorithm, "RSA-TEXTBOOK-KEYRING-V1");
    assert.ok(!JSON.stringify(wrapped).includes(userKeyring.keys[0].privateKey.d));
    assert.deepEqual(
        decryptKeyringFromStorage(wrapped, rootKeyring),
        userKeyring
    );
});
