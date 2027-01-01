import mongoose from "mongoose";

const househelpPostingSchema = new mongoose.Schema(
    {
        encryptedData: {
            type: mongoose.Schema.Types.Mixed,
            required: true,
        },
        status: {
            type: String,
            enum: ["open", "closed"],
            default: "open",
        },
        postedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        closedAt: {
            type: Date,
            default: null
        },
    },
    {timestamps: true,}
);

const HousehelpPosting = mongoose.model(
    "HousehelpPosting",
    househelpPostingSchema
);

export default HousehelpPosting;