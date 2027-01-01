import mongoose from "mongoose";

export const LOST_FOUND_TYPES = ["Lost", "Found"];

export const ITEM_CATEGORIES = [
    "Electronics",
    "Clothing",
    "Keys",
    "Wallet/ID",
    "Accessories",
    "Documents",
    "Other"
];

// a post stays on the board once it is resolved so residents can still look
// back at it, it is just no longer counted as active
export const POST_STATUSES = ["Active", "Returned"];

const lostFoundPostSchema = new mongoose.Schema(
    {
        encryptedData: {
            type: mongoose.Schema.Types.Mixed,
            required: true
        },

        status: {
            type: String,
            enum: POST_STATUSES,
            default: "Active"
        },

        postedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        resolvedAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true
    }
);

export default mongoose.model("LostFoundPost", lostFoundPostSchema);
