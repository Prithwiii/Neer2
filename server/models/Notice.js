import mongoose from "mongoose";

const noticeSchema = new mongoose.Schema(
    {
        encryptedData: {
            type: mongoose.Schema.Types.Mixed,
            required: true
        },
        postedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        }
    },
    {
        timestamps: true
    }
);

const Notice = mongoose.model("Notice", noticeSchema);

export default Notice;