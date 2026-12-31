import "dotenv/config";
import "../config/dns.js";

import mongoose from "mongoose";
import Message from "../models/Message.js";
import {
    createChatIntegrityTag,
    encryptChatMessage,
    verifyChatIntegrity
} from "../services/chatCrypto.js";
import { readKeyring } from "../services/keyManagement.js";
import {
    encryptUserField,
    initializeUserDataCrypto
} from "../services/userDataCrypto.js";

if (!process.argv.includes("--confirm")) {
    console.error(
        "This migration encrypts stored chat messages. Back up MongoDB, stop the server, then rerun with --confirm."
    );
    process.exitCode = 1;
} else if (!process.env.MONGO_URI) {
    console.error("MONGO_URI is required to migrate existing chat messages.");
    process.exitCode = 1;
} else {
    try {
        await mongoose.connect(process.env.MONGO_URI);
        await initializeUserDataCrypto();
        const keyring = await readKeyring();
        const messages = Message.collection.find({});
        let migrated = 0;

        for await (const message of messages) {
            const username = message.username.startsWith("RSA-OAEP-CUSTOM$1$")
                ? message.username
                : encryptUserField("username", message.username);
            let encryptedFields;

            if (message.encryptedText) {
                verifyChatIntegrity(message, { allowLegacyFormats: true });
                encryptedFields = {
                    username,
                    integrityTag: createChatIntegrityTag({
                        ...message,
                        username
                    })
                };
            } else {
                encryptedFields = {
                    username,
                    ...await encryptChatMessage(
                        {
                            _id: message._id,
                            text: message.text,
                            user: message.user,
                            username,
                            role: message.role
                        },
                        keyring
                    )
                };
            }

            const result = await Message.collection.updateOne(
                {
                    _id: message._id,
                    username: message.username,
                    ...(message.encryptedText
                        ? { integrityTag: message.integrityTag }
                        : {
                            encryptedText: { $exists: false },
                            text: message.text
                        })
                },
                message.encryptedText
                    ? { $set: encryptedFields }
                    : {
                        $set: encryptedFields,
                        $unset: { text: "" }
                    }
            );
            migrated += result.modifiedCount;
        }

        console.log(
            `Community chat: encrypted or updated ${migrated} existing message(s).`
        );
    } catch (error) {
        console.error(`Chat message encryption failed: ${error.message}`);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
}
