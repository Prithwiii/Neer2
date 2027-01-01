import { createHash } from "node:crypto";
import TotpChallenge from "../models/TotpChallenge.js";
import {
    TOTP_CHALLENGE_COOKIE_NAME,
    getTotpChallengeCookieOptions
} from "../config/session.js";

const clearChallengeCookie = (res) =>
    res.clearCookie(
        TOTP_CHALLENGE_COOKIE_NAME,
        getTotpChallengeCookieOptions(undefined)
    );

export const requireAuthChallenge = (purpose) => async (req, res, next) => {
    const token = req.cookies?.[TOTP_CHALLENGE_COOKIE_NAME];
    if (typeof token !== "string" || token.length < 40) {
        clearChallengeCookie(res);
        return res.status(401).json({ message: "Sign in again to continue" });
    }

    try {
        const tokenHash = createHash("sha256").update(token).digest("hex");
        const challenge = await TotpChallenge.findOne({
            tokenHash,
            purpose,
            expiresAt: { $gt: new Date() },
            attempts: { $lt: 5 }
        });
        if (!challenge) {
            clearChallengeCookie(res);
            return res.status(401).json({
                message: "Verification expired. Sign in again."
            });
        }

        req.authChallenge = challenge;
        next();
    } catch (error) {
        next(error);
    }
};
