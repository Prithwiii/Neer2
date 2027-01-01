import mongoose from "mongoose";

const totpChallengeSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        purpose: {
            type: String,
            enum: [
                "login",
                "enroll",
                "setup_code",
                "complete_enrollment"
            ],
            default: "login",
            required: true
        },
        tokenHash: {
            type: String,
            required: true,
            unique: true
        },
        attempts: {
            type: Number,
            default: 0
        },
        expiresAt: {
            type: Date,
            required: true
        }
    },
    {
        timestamps: true,
        versionKey: false
    }
);

totpChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model("TotpChallenge", totpChallengeSchema);
