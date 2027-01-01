import { createHash, randomBytes } from "node:crypto";
import ServerSession from "../models/ServerSession.js";
import User from "../models/User.js";
import {
    SESSION_ABSOLUTE_TIMEOUT_MS,
    SESSION_COOKIE_NAME,
    SESSION_IDLE_TIMEOUT_MS,
    getSessionCookieOptions
} from "../config/session.js";

export const hashSessionToken = (token) =>
    createHash("sha256").update(token).digest("hex");

export const isSessionVersionCurrent = (session, user) =>
    (session.tokenVersion || 0) === (user.tokenVersion || 0);

export const getIdleExpiry = (now, absoluteExpiresAt) =>
    new Date(
        Math.min(
            now.getTime() + SESSION_IDLE_TIMEOUT_MS,
            absoluteExpiresAt.getTime()
        )
    );

export const getSessionMetadata = (session) => ({
    expiresAt: session.expiresAt.toISOString(),
    absoluteExpiresAt: session.absoluteExpiresAt.toISOString(),
    idleTimeoutMs: SESSION_IDLE_TIMEOUT_MS,
    absoluteTimeoutMs: SESSION_ABSOLUTE_TIMEOUT_MS
});

export const setSessionCookie = (res, token, expiresAt) => {
    const maxAge = Math.max(0, expiresAt.getTime() - Date.now());
    res.cookie(
        SESSION_COOKIE_NAME,
        token,
        getSessionCookieOptions(maxAge)
    );
};

export const clearSessionCookie = (res) => {
    res.clearCookie(
        SESSION_COOKIE_NAME,
        getSessionCookieOptions(undefined)
    );
};

export const createUserSession = async (userId) => {
    const user = await User.findById(userId).select("tokenVersion");
    if (!user) throw new Error("Cannot create a session for a missing account");
    const now = new Date();
    const absoluteExpiresAt = new Date(
        now.getTime() + SESSION_ABSOLUTE_TIMEOUT_MS
    );
    const expiresAt = getIdleExpiry(now, absoluteExpiresAt);
    const token = randomBytes(32).toString("base64url");
    const session = await ServerSession.create({
        user: userId,
        tokenVersion: user.tokenVersion || 0,
        tokenHash: hashSessionToken(token),
        lastActivityAt: now,
        expiresAt,
        absoluteExpiresAt
    });

    return { token, session };
};

export const resolveUserSession = async (token, { touch = true } = {}) => {
    if (typeof token !== "string" || token.length < 40) return null;

    const session = await ServerSession.findOne({
        tokenHash: hashSessionToken(token)
    }).select("+tokenHash");
    if (!session) return null;

    const now = new Date();
    if (session.expiresAt <= now || session.absoluteExpiresAt <= now) {
        await session.deleteOne();
        return null;
    }

    const user = await User.findById(session.user).select("-password");
    if (!user) {
        await session.deleteOne();
        return null;
    }
    if (!isSessionVersionCurrent(session, user)) {
        await session.deleteOne();
        return null;
    }

    if (touch) {
        session.lastActivityAt = now;
        session.expiresAt = getIdleExpiry(now, session.absoluteExpiresAt);
        await session.save();
    }

    return { session, user };
};

export const revokeUserSession = async (token) => {
    if (typeof token !== "string" || token.length < 40) return;

    return ServerSession.findOneAndDelete({
        tokenHash: hashSessionToken(token)
    });
};

export const isSessionActive = async (sessionId) => {
    return Boolean(await getActiveSessionExpiry(sessionId));
};

export const getActiveSessionExpiry = async (sessionId) => {
    const now = new Date();
    const session = await ServerSession.findOne({
        _id: sessionId,
        expiresAt: { $gt: now },
        absoluteExpiresAt: { $gt: now }
    })
        .select("expiresAt user tokenVersion")
        .lean();
    if (!session) return null;

    const user = await User.findById(session.user)
        .select("tokenVersion")
        .lean();
    if (!user || !isSessionVersionCurrent(session, user)) {
        await ServerSession.deleteOne({ _id: session._id });
        return null;
    }

    return session?.expiresAt || null;
};

export const readCookie = (cookieHeader, name) => {
    if (typeof cookieHeader !== "string") return null;

    const prefix = `${name}=`;
    const entry = cookieHeader
        .split(";")
        .map((part) => part.trim())
        .find((part) => part.startsWith(prefix));
    if (!entry) return null;

    try {
        return decodeURIComponent(entry.slice(prefix.length));
    } catch {
        return null;
    }
};
