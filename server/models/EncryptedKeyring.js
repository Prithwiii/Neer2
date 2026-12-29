import mongoose from "mongoose";

const encryptedKeyringSchema = new mongoose.Schema(
    {
        _id: {
            type: String,
            required: true
        },
        encryptedData: {
            type: mongoose.Schema.Types.Mixed,
            required: true
        }
    },
    {
        timestamps: true,
        versionKey: false,
        collection: "rsa_keyrings"
    }
);

export default mongoose.model("EncryptedKeyring", encryptedKeyringSchema);
