import mongoose from "mongoose";

const userDataKeyringSchema = new mongoose.Schema(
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
        collection: "user_data_keyrings"
    }
);

export default mongoose.model("UserDataKeyring", userDataKeyringSchema);
