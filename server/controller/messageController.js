import Message from "../models/Message.js";
import { decryptChatMessage } from "../services/chatCrypto.js";
import { readKeyring } from "../services/keyManagement.js";
import { decryptUserField } from "../services/userDataCrypto.js";

// @desc    Get recent chat history for the community room
// @route   GET /api/messages
export const getMessages = async (req, res) => {
  try {
    // Most recent 50 messages, returned oldest-first so the UI can render top-to-bottom.
    const messages = await Message.find({})
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    const keyring = await readKeyring();
    const decryptedMessages = await Promise.all(
      messages.reverse().map(async (message) => {
        const decryptedMessage = await decryptChatMessage(message, keyring);
        return {
          ...decryptedMessage,
          username: decryptUserField("username", message.username)
        };
      })
    );
    res.status(200).json(decryptedMessages);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch messages", error: error.message });
  }
};
