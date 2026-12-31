import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import Message from "../models/Message.js";
import {
    decryptChatMessage,
    encryptChatMessage,
    verifyChatIntegrity
} from "../services/chatCrypto.js";
import { generateRsaKeyPair } from "../utils/rsa.js";
import { hmac } from "../utils/hmac.js";

const TEST_HMAC_KEY = Buffer.alloc(32, 0x42).toString("base64");
const TEST_ENCRYPTED_USERNAME = "RSA-OAEP-CUSTOM$1$test-key$YWJj";

const withChatHmacKey = async (callback) => {
    const originalKey = process.env.CHAT_HMAC_KEY;
    process.env.CHAT_HMAC_KEY = TEST_HMAC_KEY;

    try {
        return await callback();
    } finally {
        if (originalKey === undefined) {
            delete process.env.CHAT_HMAC_KEY;
        } else {
            process.env.CHAT_HMAC_KEY = originalKey;
        }
    }
};

const createTestKeyring = () => {
    const pair = generateRsaKeyPair({ bits: 512, keyId: "chat-test-v1" });
    return { activeKeyId: pair.keyId, keys: [pair] };
};

test("message schema rejects a plaintext sender username", async () => {
    const message = new Message({
        user: new mongoose.Types.ObjectId(),
        username: "Resident",
        role: "resident",
        encryptedText: {},
        integrityTag: "0".repeat(64)
    });

    await assert.rejects(
        message.validate(),
        (error) => {
            assert.match(
                error.errors.username.message,
                /custom RSA-OAEP encryption/
            );
            return true;
        }
    );
});

test("chat messages encrypt, authenticate, verify, and decrypt", async () =>
    withChatHmacKey(async () => {
        const keyring = createTestKeyring();
        const fields = {
            _id: "message-123",
            user: "user-123",
            username: TEST_ENCRYPTED_USERNAME,
            role: "resident",
            text: "Hello, community"
        };
        const protectedFields = await encryptChatMessage(fields, keyring);
        const { text, ...messageMetadata } = fields;
        const storedMessage = {
            ...messageMetadata,
            ...protectedFields,
            createdAt: new Date("2026-12-31T00:00:00.000Z")
        };

        assert.equal(Object.hasOwn(storedMessage, "text"), false);
        assert.equal(
            (await decryptChatMessage(storedMessage, keyring)).text,
            text
        );
    }));

test("chat message tampering fails integrity verification", async () =>
    withChatHmacKey(async () => {
        const fields = {
            _id: "message-123",
            user: "user-123",
            username: TEST_ENCRYPTED_USERNAME,
            role: "resident",
            text: "Hello, community"
        };
        const protectedFields = await encryptChatMessage(fields, createTestKeyring());
        const { text, ...messageMetadata } = fields;
        const storedMessage = { ...messageMetadata, ...protectedFields };

        assert.throws(
            () =>
                verifyChatIntegrity({
                    ...storedMessage,
                    encryptedText: {
                        ...storedMessage.encryptedText,
                        blocks: [
                            `${BigInt(storedMessage.encryptedText.blocks[0]) + 1n}`
                        ]
                    }
                }),
            /integrity verification failed/
        );
        assert.throws(
            () =>
                verifyChatIntegrity({
                    ...storedMessage,
                    username: "RSA-OAEP-CUSTOM$1$other-key$YWJj"
                }),
            /integrity verification failed/
        );
    }));

test("migration can verify a legacy HMAC before re-signing", async () =>
    withChatHmacKey(async () => {
        const fields = {
            _id: "message-legacy",
            user: "user-123",
            username: TEST_ENCRYPTED_USERNAME,
            role: "resident",
            text: "Legacy encrypted message"
        };
        const { encryptedText } = await encryptChatMessage(
            fields,
            createTestKeyring()
        );
        const legacyPayload = {
            user: fields.user,
            username: "Legacy username",
            role: fields.role,
            encryptedText: {
                algorithm: encryptedText.algorithm,
                keyId: encryptedText.keyId,
                byteLength: encryptedText.byteLength,
                blocks: encryptedText.blocks
            }
        };
        const legacyMessage = {
            ...legacyPayload,
            _id: fields._id,
            integrityTag: hmac(
                "sha256",
                Buffer.from(TEST_HMAC_KEY, "base64"),
                JSON.stringify(legacyPayload)
            ).toString("hex")
        };

        assert.throws(
            () => verifyChatIntegrity(legacyMessage),
            /integrity verification failed/
        );
        assert.doesNotThrow(() =>
            verifyChatIntegrity(legacyMessage, { allowLegacyFormats: true })
        );
    }));

test("chat integrity verification requires a configured HMAC key", () => {
    const originalKey = process.env.CHAT_HMAC_KEY;
    delete process.env.CHAT_HMAC_KEY;

    try {
        assert.throws(
            () =>
                verifyChatIntegrity({
                    _id: "message-123",
                    user: "user-123",
                    username: TEST_ENCRYPTED_USERNAME,
                    role: "resident",
                    encryptedText: {
                        algorithm: "RSA-TEXTBOOK-BLOCKS-V1",
                        keyId: "chat-test-v1",
                        byteLength: 0,
                        blocks: []
                    },
                    integrityTag: "0".repeat(64)
                }),
            /CHAT_HMAC_KEY must be configured/
        );
    } finally {
        if (originalKey !== undefined) {
            process.env.CHAT_HMAC_KEY = originalKey;
        }
    }
});
