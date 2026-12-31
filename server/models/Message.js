import mongoose from "mongoose";

const messageSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    // Denormalized so the frontend doesn't need to look up usernames per message.
    username: {
      type: String,
      required: true,
      match: [/^RSA-OAEP-CUSTOM\$1\$/, "Username must use custom RSA-OAEP encryption"],
    },
    // Denormalized the same way as username, so the frontend can show
    // each sender's role without a separate lookup.
    role: {
      type: String,
      enum: ["staff", "resident", "committee"],
      required: true,
    },
    encryptedText: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    integrityTag: {
      type: String,
      required: true,
      match: /^[a-f0-9]{64}$/,
    },
  },
  { timestamps: true }
);

const Message = mongoose.model("Message", messageSchema);

export default Message;