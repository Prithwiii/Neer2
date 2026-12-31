import { timingSafeEqual } from "node:crypto";
import { decryptFeatureData, encryptFeatureData } from "./keyManagement.js";
import { hmac } from "../utils/hmac.js";

const getChatHmacKey = () => {
    const encodedKey = process.env.CHAT_HMAC_KEY;
    if (typeof encodedKey !== "string" || !encodedKey) {
        throw new Error("CHAT_HMAC_KEY must be configured for community chat");
    }

    const key = Buffer.from(encodedKey, "base64");
    if (key.length !== 32 || key.toString("base64") !== encodedKey) {
        throw new Error("CHAT_HMAC_KEY must be a base64-encoded 32-byte secret");
    }

    return key;
};

const authenticatedMessageData = (
    message,
    { includeMessageId = true, requireEncryptedUsername = true } = {}
) => {
    const { encryptedText } = message;
    if (
        !encryptedText ||
        encryptedText.algorithm !== "RSA-TEXTBOOK-BLOCKS-V1" ||
        typeof encryptedText.keyId !== "string" ||
        !Number.isInteger(encryptedText.byteLength) ||
        !Array.isArray(encryptedText.blocks) ||
        !encryptedText.blocks.every((block) => typeof block === "string") ||
        (includeMessageId && !message._id) ||
        !message.user ||
        typeof message.username !== "string" ||
        (requireEncryptedUsername &&
            !message.username.startsWith("RSA-OAEP-CUSTOM$1$")) ||
        typeof message.role !== "string"
    ) {
        throw new Error("Chat message integrity data is malformed");
    }

    const authenticatedData = {};
    if (includeMessageId) authenticatedData.id = String(message._id);
    Object.assign(authenticatedData, {
        user: String(message.user),
        username: message.username,
        role: message.role,
        encryptedText: {
            algorithm: encryptedText.algorithm,
            keyId: encryptedText.keyId,
            byteLength: encryptedText.byteLength,
            blocks: encryptedText.blocks
        }
    });
    return JSON.stringify(authenticatedData);
};

export const createChatIntegrityTag = (message) =>
    hmac("sha256", getChatHmacKey(), authenticatedMessageData(message)).toString("hex");

export const verifyChatIntegrity = (
    message,
    { allowLegacyFormats = false } = {}
) => {
    if (
        typeof message.integrityTag !== "string" ||
        !/^[a-f0-9]{64}$/i.test(message.integrityTag)
    ) {
        throw new Error("Chat message integrity tag is invalid");
    }

    const providedTag = Buffer.from(message.integrityTag, "hex");
    const key = getChatHmacKey();
    const formats = allowLegacyFormats
        ? [
            { includeMessageId: true, requireEncryptedUsername: true },
            { includeMessageId: true, requireEncryptedUsername: false },
            { includeMessageId: false, requireEncryptedUsername: false }
        ]
        : [{ includeMessageId: true, requireEncryptedUsername: true }];
    const expectedTags = [];
    for (const format of formats) {
        if (
            format.requireEncryptedUsername &&
            (typeof message.username !== "string" ||
                !message.username.startsWith("RSA-OAEP-CUSTOM$1$"))
        ) {
            continue;
        }
        expectedTags.push(
            hmac("sha256", key, authenticatedMessageData(message, format))
        );
    }

    if (
        !expectedTags.some((expectedTag) =>
            timingSafeEqual(expectedTag, providedTag)
        )
    ) {
        throw new Error("Chat message integrity verification failed");
    }
};

export const encryptChatMessage = async (message, keyring) => {
    if (typeof message.text !== "string" || !message.text.trim()) {
        throw new Error("Chat message text is required");
    }
    if (
        typeof message.username !== "string" ||
        !message.username.startsWith("RSA-OAEP-CUSTOM$1$")
    ) {
        throw new Error("Chat usernames must use the user-data RSA encryption");
    }

    const encryptedText = await encryptFeatureData(message.text, keyring);
    const authenticatedMessage = {
        _id: message._id,
        encryptedText,
        user: message.user,
        username: message.username,
        role: message.role
    };

    return {
        encryptedText,
        integrityTag: createChatIntegrityTag(authenticatedMessage)
    };
};

export const decryptChatMessage = async (message, keyring) => {
    verifyChatIntegrity(message);
    const text = await decryptFeatureData(message.encryptedText, keyring);
    if (typeof text !== "string") {
        throw new Error("Decrypted chat message is not text");
    }

    return {
        _id: message._id,
        user: message.user,
        username: message.username,
        role: message.role,
        text,
        createdAt: message.createdAt
    };
};
