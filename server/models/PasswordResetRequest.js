import mongoose from "mongoose";

const passwordResetRequestSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        status: {
            type: String,
            enum: ["pending", "approved", "rejected", "redeeming", "completed"],
            default: "pending",
            required: true
        },
        resetCodeHash: {
            type: String,
            select: false
        },
        resetCodeExpiresAt: {
            type: Date,
            select: false
        },
        reviewedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User"
        },
        reviewedAt: {
            type: Date
        }
    },
    {
        timestamps: true,
        versionKey: false
    }
);

passwordResetRequestSchema.index(
    { user: 1 },
    {
        unique: true,
        partialFilterExpression: { status: "pending" }
    }
);
passwordResetRequestSchema.index({ status: 1, createdAt: 1 });
passwordResetRequestSchema.index(
    { resetCodeHash: 1 },
    { unique: true, sparse: true }
);

export default mongoose.model("PasswordResetRequest", passwordResetRequestSchema);
