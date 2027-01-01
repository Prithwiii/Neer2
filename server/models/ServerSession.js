import mongoose from "mongoose";

const serverSessionSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        tokenVersion: {
            type: Number,
            default: 0
        },
        tokenHash: {
            type: String,
            required: true,
            select: false
        },
        lastActivityAt: {
            type: Date,
            required: true
        },
        expiresAt: {
            type: Date,
            required: true
        },
        absoluteExpiresAt: {
            type: Date,
            required: true
        }
    },
    {
        timestamps: true,
        versionKey: false
    }
);

serverSessionSchema.index({ tokenHash: 1 }, { unique: true });
serverSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model("ServerSession", serverSessionSchema);
