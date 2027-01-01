import test from "node:test";
import assert from "node:assert/strict";

import ServerSession from "../models/ServerSession.js";
import { getSessionCookieOptions } from "../config/session.js";
import {
    getIdleExpiry,
    hashSessionToken,
    isSessionVersionCurrent
} from "../services/serverSession.js";
import protect, { hasCompletedSecondFactor } from "../middleware/authMiddleware.js";

test("server-side session credentials are stored only as a hidden hash", () => {
    assert.equal(ServerSession.schema.path("tokenHash").options.select, false);
    assert.ok(ServerSession.schema.path("expiresAt"));
    assert.ok(ServerSession.schema.path("absoluteExpiresAt"));

    const indexes = ServerSession.schema.indexes();
    assert.ok(indexes.some(([fields, options]) =>
        fields.expiresAt === 1 && options.expireAfterSeconds === 0
    ));
});

test("session token hashing is deterministic without storing the raw value", () => {
    const sessionToken = "random-session-credential-value";
    const firstHash = hashSessionToken(sessionToken);

    assert.match(firstHash, /^[a-f0-9]{64}$/);
    assert.equal(hashSessionToken(sessionToken), firstHash);
    assert.notEqual(hashSessionToken(`${sessionToken}-other`), firstHash);
    assert.notEqual(firstHash, sessionToken);
});

test("REST authentication ignores bearer tokens and requires the HttpOnly session cookie", async () => {
    const response = {
        statusCode: 0,
        body: null,
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(body) {
            this.body = body;
            return this;
        }
    };

    await protect(
        {
            cookies: {},
            headers: { authorization: "Bearer client-readable-token" }
        },
        response,
        () => assert.fail("Bearer token must not authenticate")
    );

    assert.equal(response.statusCode, 401);
    assert.equal(response.body.message, "No active session");
});

test("idle expiry never goes past the absolute session deadline", () => {
    const now = new Date("2026-12-31T00:00:00.000Z");
    const absoluteExpiresAt = new Date("2026-12-31T00:10:00.000Z");

    assert.equal(
        getIdleExpiry(now, absoluteExpiresAt).toISOString(),
        "2026-12-31T00:10:00.000Z"
    );
    assert.equal(
        getIdleExpiry(now, new Date("2026-12-31T09:00:00.000Z")).getTime(),
        now.getTime() + 30 * 60 * 1000
    );
});

test("protected access and sessions require the current enrolled 2FA state", () => {
    assert.equal(hasCompletedSecondFactor({ accountStatus: "pending_2fa", totpEnabled: true }), false);
    assert.equal(hasCompletedSecondFactor({ accountStatus: "active", totpEnabled: false }), false);
    assert.equal(hasCompletedSecondFactor({ accountStatus: "active", totpEnabled: true }), true);

    assert.equal(isSessionVersionCurrent({ tokenVersion: 2 }, { tokenVersion: 2 }), true);
    assert.equal(isSessionVersionCurrent({ tokenVersion: 2 }, { tokenVersion: 3 }), false);
    assert.equal(isSessionVersionCurrent({}, { tokenVersion: 0 }), true);
});

test("session cookies are HttpOnly, SameSite protected, and Secure in production", () => {
    const previousNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";

    try {
        const options = getSessionCookieOptions(60_000);
        assert.equal(options.httpOnly, true);
        assert.equal(options.secure, true);
        assert.equal(options.sameSite, "none");
        assert.equal(options.path, "/");
        assert.equal(options.maxAge, 60_000);
    } finally {
        if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = previousNodeEnv;
    }
});
