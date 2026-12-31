import "dotenv/config";
//change here to modify session time
export const SESSION_IDLE_TIMEOUT_MS = 8 * 60 * 60 * 1000;
export const SESSION_ABSOLUTE_TIMEOUT_MS = 8 * 60 * 60 * 1000;
export const SESSION_COOKIE_NAME = "neer_session";
export const TOTP_CHALLENGE_COOKIE_NAME = "neer_totp_challenge";
export const CLIENT_ORIGIN = new URL(
    process.env.CLIENT_URL || "http://localhost:5173"
).origin;

export const getSessionCookieOptions = (maxAge) => ({
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    path: "/",
    maxAge
});

export const getTotpChallengeCookieOptions = (maxAge) => ({
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    path: "/api/auth",
    maxAge
});
