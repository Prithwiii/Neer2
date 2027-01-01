import { randomBytes } from "node:crypto";
import PasswordResetRequest from "../models/PasswordResetRequest.js";
import ServerSession from "../models/ServerSession.js";
import User from "../models/User.js";
import { hashPassword } from "../utils/hashPassword.js";
import {
    findUserByEmail,
    normalizeUserValue
} from "../utils/userLookup.js";
import {
    ELIGIBLE_PASSWORD_RESET_ROLES,
    hashResetCode,
    matchesPasswordResetIdentity
} from "../utils/passwordReset.js";

const RESET_CODE_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_CODE_PATTERN = /^[A-Za-z0-9_-]{32}$/;
const GENERIC_REQUEST_MESSAGE =
    "If the details match an eligible account, the request has been submitted for administrator review.";

export const submitPasswordResetRequest = async (req, res) => {
    const { username, flatNumber, email } = req.body ?? {};
    if (
        typeof username !== "string" ||
        !username.trim() ||
        typeof flatNumber !== "string" ||
        !/^\d+-[A-Za-z]$/.test(flatNumber.trim()) ||
        typeof email !== "string" ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    ) {
        return res.status(400).json({
            message: "Enter a username, valid flat number, and valid email address"
        });
    }

    try {
        const user = await findUserByEmail(
            normalizeUserValue("email", email),
            "username email role flatNumber"
        );
        if (user && matchesPasswordResetIdentity(user, {
            username,
            flatNumber,
            email
        })) {
            const pending = await PasswordResetRequest.exists({
                user: user._id,
                status: "pending"
            });
            if (!pending) {
                await PasswordResetRequest.updateMany(
                    { user: user._id, status: "approved" },
                    {
                        $set: { status: "rejected" },
                        $unset: { resetCodeHash: "", resetCodeExpiresAt: "" }
                    }
                );
                try {
                    await PasswordResetRequest.create({ user: user._id });
                } catch (error) {
                    if (error?.code !== 11000) throw error;
                }
            }
        }

        res.status(202).json({ message: GENERIC_REQUEST_MESSAGE });
    } catch (error) {
        console.error("Password-reset request submission failed:", error);
        res.status(500).json({
            message: "Could not submit the request. Please try again later."
        });
    }
};

export const redeemPasswordResetCode = async (req, res) => {
    const { code, password } = req.body ?? {};
    if (
        typeof code !== "string" ||
        !RESET_CODE_PATTERN.test(code.trim()) ||
        typeof password !== "string" ||
        password.length < 8
    ) {
        return res.status(400).json({
            message: "Enter a valid reset code and a password of at least 8 characters"
        });
    }

    try {
        const tokenHash = hashResetCode(code.trim());
        const request = await PasswordResetRequest.findOne({
            status: "approved",
            resetCodeHash: tokenHash,
            resetCodeExpiresAt: { $gt: new Date() }
        }).select("+resetCodeHash +resetCodeExpiresAt");
        if (!request) {
            return res.status(400).json({ message: "Reset code is invalid or expired" });
        }

        const user = await User.findById(request.user).select("role");
        if (!user || !ELIGIBLE_PASSWORD_RESET_ROLES.includes(user.role)) {
            return res.status(400).json({ message: "Reset code is invalid or expired" });
        }

        const claimed = await PasswordResetRequest.findOneAndUpdate(
            {
                _id: request._id,
                status: "approved",
                resetCodeHash: tokenHash,
                resetCodeExpiresAt: { $gt: new Date() }
            },
            {
                $set: { status: "redeeming" },
                $unset: { resetCodeHash: "", resetCodeExpiresAt: "" }
            },
            { new: true }
        );
        if (!claimed) {
            return res.status(400).json({ message: "Reset code is invalid or expired" });
        }

        const updated = await User.updateOne(
            { _id: user._id, role: { $in: ELIGIBLE_PASSWORD_RESET_ROLES } },
            {
                $set: { password: await hashPassword(password) },
                $inc: { tokenVersion: 1 }
            }
        );
        if (updated.modifiedCount !== 1) {
            await PasswordResetRequest.updateOne(
                { _id: claimed._id, status: "redeeming" },
                { $set: { status: "rejected" } }
            );
            return res.status(400).json({ message: "Reset code is invalid or expired" });
        }

        await PasswordResetRequest.updateOne(
            { _id: claimed._id, status: "redeeming" },
            { $set: { status: "completed", reviewedAt: new Date() } }
        );
        try {
            const sessions = await ServerSession.find({ user: user._id })
                .select("_id")
                .lean();
            for (const session of sessions) {
                req.app
                    .get("io")
                    ?.in(`session-${session._id}`)
                    .disconnectSockets(true);
            }
            await ServerSession.deleteMany({ user: user._id });
        } catch (error) {
            console.error(
                "Password reset succeeded, but session cleanup failed:",
                error
            );
        }

        res.status(200).json({
            message: "Password reset. Sign in with your new password and authenticator code."
        });
    } catch (error) {
        console.error("Password reset redemption failed:", error);
        res.status(500).json({
            message: "Could not complete the password reset. Submit a new request if the code was consumed."
        });
    }
};

export const getPasswordResetRequests = async (req, res) => {
    try {
        const requests = await PasswordResetRequest.find({ status: "pending" })
            .populate("user", "username email role flatNumber")
            .sort({ createdAt: 1 });
        res.json(requests);
    } catch (error) {
        console.error("Failed to load password-reset requests:", error);
        res.status(500).json({ message: "Failed to load password-reset requests" });
    }
};

export const approvePasswordResetRequest = async (req, res) => {
    try {
        const code = randomBytes(24).toString("base64url");
        const request = await PasswordResetRequest.findOneAndUpdate(
            { _id: req.params.id, status: "pending" },
            {
                $set: {
                    status: "approved",
                    resetCodeHash: hashResetCode(code),
                    resetCodeExpiresAt: new Date(Date.now() + RESET_CODE_TTL_MS),
                    reviewedBy: req.user._id,
                    reviewedAt: new Date()
                }
            },
            { new: true }
        ).populate("user", "username email role flatNumber");

        if (!request) {
            return res.status(404).json({
                message: "Pending password-reset request not found"
            });
        }

        res.status(200).json({
            message: "Approved. Hand the reset code to the user out of band; it expires in 24 hours.",
            resetCode: code,
            request
        });
    } catch (error) {
        console.error("Failed to approve password-reset request:", error);
        res.status(500).json({ message: "Failed to approve password-reset request" });
    }
};

export const rejectPasswordResetRequest = async (req, res) => {
    try {
        const request = await PasswordResetRequest.findOneAndUpdate(
            { _id: req.params.id, status: "pending" },
            {
                $set: {
                    status: "rejected",
                    reviewedBy: req.user._id,
                    reviewedAt: new Date()
                }
            },
            { new: true }
        );
        if (!request) {
            return res.status(404).json({
                message: "Pending password-reset request not found"
            });
        }
        res.status(200).json({ message: "Request rejected" });
    } catch (error) {
        console.error("Failed to reject password-reset request:", error);
        res.status(500).json({ message: "Failed to reject password-reset request" });
    }
};
