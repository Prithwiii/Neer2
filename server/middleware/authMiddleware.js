import { USER_ROLES } from "../models/User.js";
import { SESSION_COOKIE_NAME, getSessionCookieOptions } from "../config/session.js";
import { resolveUserSession } from "../services/serverSession.js";

export const hasCompletedSecondFactor = (user) =>
    user?.accountStatus === "active" && user.totpEnabled === true;

const createProtectMiddleware = (touch) => async (req, res, next) => {
    const token = req.cookies?.[SESSION_COOKIE_NAME];
    if (!token) {
        return res.status(401).json({ message: "No active session" });
    }

    try {
        const resolved = await resolveUserSession(token, { touch });
        if (!resolved) {
            res.clearCookie(
                SESSION_COOKIE_NAME,
                getSessionCookieOptions(undefined)
            );
            return res.status(401).json({ message: "Session expired or invalid" });
        }

        const { session, user } = resolved;
        if (!USER_ROLES.includes(user.role)) {
            return res.status(403).json({ message: "This account has an invalid role" });
        }
        if (!hasCompletedSecondFactor(user)) {
            await session.deleteOne();
            res.clearCookie(
                SESSION_COOKIE_NAME,
                getSessionCookieOptions(undefined)
            );
            return res.status(403).json({
                message: "Complete two-factor authentication before accessing the app"
            });
        }

        req.user = user;
        req.session = session;
        res.cookie(
            SESSION_COOKIE_NAME,
            token,
            getSessionCookieOptions(
                Math.max(0, session.expiresAt.getTime() - Date.now())
            )
        );
        res.setHeader("X-Session-Expires-At", session.expiresAt.toISOString());
        next();
    } catch (error) {
        next(error);
    }
};

const protect = createProtectMiddleware(true);

export const protectWithoutTouch = createProtectMiddleware(false);

export default protect;