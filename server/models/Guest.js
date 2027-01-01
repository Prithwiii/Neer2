import mongoose from "mongoose";

const guestSchema = new mongoose.Schema(
    {
        encryptedData: {
            type: mongoose.Schema.Types.Mixed,
            required: true
        },

        passcodeHash: {
            type: String,
            required: true
        },

        checkedIn: {
            type: Boolean,
            default: false
        },

        checkedInAt: {
            type: Date,
            default: null
        },

        registeredBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        }
    },
    {
        timestamps: true
    }
);

export default mongoose.model("Guest", guestSchema);