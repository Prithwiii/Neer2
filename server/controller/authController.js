console.log("auth routes loaded");

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import User, { USER_ROLES } from "../models/User.js";
import TotpChallenge from "../models/TotpChallenge.js";
import BuildingLocation from "../models/BuildingLocation.js";
import { hashPassword, comparePassword } from "../utils/hashPassword.js";
import { RSA_OAEP_MAX_BYTES } from "../services/userDataCrypto.js";
import {
    clearSessionCookie,
    createUserSession,
    getSessionMetadata,
    revokeUserSession,
    setSessionCookie
} from "../services/serverSession.js";
import {
    SESSION_COOKIE_NAME,
    TOTP_CHALLENGE_COOKIE_NAME,
    getTotpChallengeCookieOptions
} from "../config/session.js";
import {
    findUserByEmail,
    findUserByEmailOrUsername,
    normalizeUserValue
} from "../utils/userLookup.js";
import {
    createTotpUri,
    generateTotpSecret,
    verifyTotp
} from "../services/totp.js";

const TOTP_CHALLENGE_TTL_MS = 5 * 60 * 1000;
const TOTP_CHALLENGE_MAX_ATTEMPTS = 5;
const ENROLLMENT_CHALLENGE_TTL_MS = 15 * 60 * 1000;
const SETUP_CODE_TTL_MS = 24 * 60 * 60 * 1000;

const clearTotpChallengeCookie = (res) => {
    res.clearCookie(
        TOTP_CHALLENGE_COOKIE_NAME,
        getTotpChallengeCookieOptions(undefined)
    );
};

const hashSecret = (value) =>
    createHash("sha256").update(value, "utf8").digest("hex");

const matchesHash = (value, expectedHash) => {
    if (typeof value !== "string" || !/^[a-f0-9]{64}$/.test(expectedHash || "")) {
        return false;
    }
    const actual = Buffer.from(hashSecret(value), "hex");
    const expected = Buffer.from(expectedHash, "hex");
    return timingSafeEqual(actual, expected);
};

const createAuthChallenge = async (res, user, purpose, ttl = ENROLLMENT_CHALLENGE_TTL_MS) => {
    const token = randomBytes(32).toString("base64url");
    await TotpChallenge.deleteMany({ user: user._id });
    await TotpChallenge.create({
        user: user._id,
        purpose,
        tokenHash: hashSecret(token),
        expiresAt: new Date(Date.now() + ttl)
    });
    res.cookie(
        TOTP_CHALLENGE_COOKIE_NAME,
        token,
        getTotpChallengeCookieOptions(ttl)
    );
};

const beginAuthChallenge = async (req, res, user, purpose, ttl) => {
    await revokeCurrentSession(req);
    clearSessionCookie(res);
    await createAuthChallenge(res, user, purpose, ttl);
};

const generateRecoveryCodes = () =>
    Array.from({ length: 10 }, () => randomBytes(8).toString("hex"));

const recordChallengeFailure = async (challenge) => {
    await TotpChallenge.updateOne(
        { _id: challenge._id },
        { $inc: { attempts: 1 } }
    );
};

const issueUserSession = async (req, res, user, additionalData = {}) => {
    const { token, session } = await createUserSession(user._id);
    await revokeCurrentSession(req);
    clearTotpChallengeCookie(res);
    setSessionCookie(res, token, session.expiresAt);
    res.status(200).json({
        _id: user._id,
        username: user.username,
        email: user.email,
        role: user.role,
        flatNumber: user.flatNumber || null,
        intercomEnabled: user.intercomEnabled,
        intercomAccess: user.intercomAccess,
        session: getSessionMetadata(session),
        ...additionalData
    });
};

const revokeCurrentSession = async (req) => {
    const session = await revokeUserSession(req.cookies?.[SESSION_COOKIE_NAME]);
    if (session) {
        req.app
            .get("io")
            ?.in(`session-${session._id}`)
            .disconnectSockets(true);
    }
};

export const registerUser = async (req, res) => {
    try {
        const { username, email, password, flatNumber, role } = req.body ?? {};

        if (role !== undefined && role !== "resident") {
            return res.status(403).json({
                message: "Public registration is limited to resident accounts"
            });
        }

        if (
            typeof username !== "string" ||
            !username.trim() ||
            typeof email !== "string" ||
            !email.trim() ||
            typeof password !== "string" ||
            !password.trim()
        ) {
            return res.status(400).json({
                message: "Username, email, and password are required"
            });
        }

        const normalizedUsername = normalizeUserValue("username", username);
        const normalizedEmail = normalizeUserValue("email", email);
        const normalizedFlatNumber = typeof flatNumber === "string"
            ? flatNumber.trim().toUpperCase()
            : "";

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
            return res.status(400).json({
                message: "Enter a valid email address"
            });
        }

        if (!/^\d+-[A-Z]$/.test(normalizedFlatNumber)) {
            return res.status(400).json({
                message: "Flat number must use the format 10-A"
            });
        }

        if (
            [normalizedUsername, normalizedEmail, normalizedFlatNumber]
                .some((value) => Buffer.byteLength(value, "utf8") > RSA_OAEP_MAX_BYTES)
        ) {
            return res.status(400).json({
                message: `Profile fields must be ${RSA_OAEP_MAX_BYTES} bytes or fewer`
            });
        }

        const flat = await BuildingLocation.findOne({
            category: "Flat",
            flatNumber: normalizedFlatNumber
        });
        if (!flat) {
            return res.status(400).json({
                message: "The selected flat does not exist"
            });
        }

        const existingUser = await findUserByEmailOrUsername(
            normalizedEmail,
            normalizedUsername,
            "username email"
        );
        if (existingUser) {
            return res.status(409).json({
                message: "An account with that email or username already exists"
            });
        }

        const user = await User.create({
            username: normalizedUsername,
            email: normalizedEmail,
            password: await hashPassword(password),
            role: "resident",
            flatNumber: normalizedFlatNumber,
            accountStatus: "pending_2fa",
            totpEnabled: false
        });

        await BuildingLocation.updateOne(
            {
                category: "Flat",
                flatNumber: normalizedFlatNumber
            },
            { $set: { state: "Occupied" } }
        );

        await beginAuthChallenge(
            req,
            res,
            user,
            "enroll",
            ENROLLMENT_CHALLENGE_TTL_MS
        );
        res.status(201).json({ enrollmentRequired: true });
    } catch (error) {
        if (error?.code === 11000) {
            return res.status(409).json({
                message: "An account with that email or username already exists"
            });
        }
        if (error?.name === "ValidationError") {
            return res.status(400).json({
                message: "Registration details are invalid"
            });
        }

        console.error("User registration failed:", error);
        res.status(500).json({
            message: "Registration failed"
        });
    }
};

export const activateStaffAccount = async (req, res) => {
    try {
        const { email, code, password } = req.body ?? {};
        if (
            typeof email !== "string" ||
            !email.trim() ||
            typeof code !== "string" ||
            !code.trim() ||
            typeof password !== "string" ||
            password.length < 8
        ) {
            return res.status(400).json({
                message: "Email, setup code, and a password of at least 8 characters are required"
            });
        }

        const user = await findUserByEmail(
            normalizeUserValue("email", email),
            "username email role accountStatus +activationCodeHash +activationCodeExpiresAt"
        );
        if (
            !user ||
            user.role !== "staff" ||
            !user.activationCodeHash ||
            !user.activationCodeExpiresAt ||
            user.activationCodeExpiresAt <= new Date() ||
            !matchesHash(code.trim(), user.activationCodeHash)
        ) {
            return res.status(401).json({ message: "Invalid or expired activation details" });
        }

        user.password = await hashPassword(password);
        user.activationCodeHash = undefined;
        user.activationCodeExpiresAt = undefined;
        user.accountStatus = "pending_2fa";
        await user.save();

        await beginAuthChallenge(
            req,
            res,
            user,
            "enroll",
            ENROLLMENT_CHALLENGE_TTL_MS
        );
        res.status(200).json({ enrollmentRequired: true });
    } catch (error) {
        console.error("Staff activation failed:", error);
        res.status(500).json({ message: "Staff activation failed" });
    }
};

export const loginUser = async (req, res) => {
    try {
        const { email, password } = req.body ?? {};
        if (
            typeof email !== "string" ||
            !email.trim() ||
            typeof password !== "string" ||
            !password
        ) {
            return res.status(400).json({
                message: "Email and password are required"
            });
        }

        const normalizedEmail = normalizeUserValue("email", email);
        const matchingUser = await findUserByEmail(
            normalizedEmail,
            "username email password role flatNumber intercomEnabled intercomAccess totpEnabled accountStatus +setupCodeHash +setupCodeExpiresAt"
        );
        if (!matchingUser) {
            return res.status(401).json({
                message: "Invalid credentials"
            });
        }
        const user = await User.findById(matchingUser._id)
            .select("+totpSecret +setupCodeHash +setupCodeExpiresAt");
        if (!user) {
            return res.status(401).json({ message: "Invalid credentials" });
        }

        const isMatch = typeof user.password === "string" &&
            await comparePassword(password, user.password);
        if (!isMatch) {
            return res.status(401).json({
                message: "Invalid credentials"
            });
        }

        if (!USER_ROLES.includes(user.role)) {
            return res.status(403).json({
                message: "This account has an invalid role. Contact an administrator."
            });
        }

        if (user.setupCodeHash) {
            await beginAuthChallenge(req, res, user, "setup_code");
            return res.status(200).json({ setupCodeRequired: true });
        }
        if (user.accountStatus === "active" && user.totpEnabled) {
            await beginAuthChallenge(
                req,
                res,
                user,
                "login",
                TOTP_CHALLENGE_TTL_MS
            );
            return res.status(200).json({ totpRequired: true });
        }

        await beginAuthChallenge(
            req,
            res,
            user,
            "enroll",
            ENROLLMENT_CHALLENGE_TTL_MS
        );
        res.status(200).json({ enrollmentRequired: true });
    } catch (error) {
        console.error("User login failed:", error);
        res.status(500).json({
            message: "Login failed"
        });
    }
};

export const verifyLoginTotp = async (req, res) => {
    try {
        const token = req.cookies?.[TOTP_CHALLENGE_COOKIE_NAME];
        if (typeof token !== "string" || token.length < 40) {
            clearTotpChallengeCookie(res);
            return res.status(401).json({ message: "Sign in again to continue" });
        }

        const tokenHash = hashSecret(token);
        const challenge = await TotpChallenge.findOne(
            {
                tokenHash,
                purpose: "login",
                expiresAt: { $gt: new Date() },
                attempts: { $lt: TOTP_CHALLENGE_MAX_ATTEMPTS }
            }
        );
        if (!challenge) {
            clearTotpChallengeCookie(res);
            return res.status(401).json({
                message: "Verification expired. Sign in again."
            });
        }

        const user = await User.findById(challenge.user)
            .select("+totpSecret +recoveryCodeHashes");
        const step = user?.accountStatus === "active" && user.totpEnabled
            ? verifyTotp(user.totpSecret, req.body?.code)
            : null;
        let recoveryUsed = false;
        if (step === null && typeof req.body?.code === "string" && user) {
            const recoveryHash = hashSecret(req.body.code.trim().toLowerCase());
            const updatedUser = await User.findOneAndUpdate(
                { _id: user._id, recoveryCodeHashes: recoveryHash },
                { $pull: { recoveryCodeHashes: recoveryHash } },
                { new: true }
            );
            recoveryUsed = Boolean(updatedUser);
        }
        if (step === null && !recoveryUsed) {
            await recordChallengeFailure(challenge);
            return res.status(401).json({ message: "Invalid verification code" });
        }

        if (step !== null) {
            const updated = await User.updateOne(
                {
                    _id: user._id,
                    accountStatus: "active",
                    totpEnabled: true,
                    $or: [
                        { lastTotpStep: { $lt: step } },
                        { lastTotpStep: null }
                    ]
                },
                { $set: { lastTotpStep: step } }
            );
            if (updated.modifiedCount !== 1) {
                clearTotpChallengeCookie(res);
                return res.status(401).json({ message: "Verification code already used" });
            }
        }

        const consumed = await TotpChallenge.deleteOne({ _id: challenge._id });
        if (consumed.deletedCount !== 1) {
            clearTotpChallengeCookie(res);
            return res.status(401).json({ message: "Verification code already used" });
        }
        await issueUserSession(req, res, user);
    } catch (error) {
        console.error("Two-factor login verification failed:", error);
        res.status(500).json({ message: "Two-factor verification failed" });
    }
};

export const getTotpStatus = async (req, res) => {
    res.json({ enabled: Boolean(req.user.totpEnabled) });
};

export const beginTotpSetup = async (req, res) => {
    try {
        const user = await User.findById(req.authChallenge.user)
            .select("+totpSecret");
        if (!user) {
            return res.status(404).json({ message: "Account not found" });
        }
        if (user.totpEnabled) {
            return res.status(409).json({
                message: "Two-factor authentication is already enabled"
            });
        }

        if (!user.totpSecret) {
            user.totpSecret = generateTotpSecret();
            await user.save();
        }

        res.json({
            secret: user.totpSecret,
            uri: createTotpUri(user.totpSecret, user.email)
        });
    } catch (error) {
        console.error("Two-factor setup could not be started:", error);
        res.status(500).json({ message: "Could not start two-factor setup" });
    }
};

export const enableTotp = async (req, res) => {
    try {
        const challenge = req.authChallenge;
        const user = await User.findById(challenge.user).select("+totpSecret");
        if (!user) {
            return res.status(404).json({ message: "Account not found" });
        }
        if (user.totpEnabled) {
            return res.status(409).json({
                message: "Two-factor authentication is already enabled"
            });
        }
        if (!user.totpSecret) {
            return res.status(400).json({
                message: "Start setup before verifying an authenticator code"
            });
        }

        const step = verifyTotp(user.totpSecret, req.body?.code);
        if (step === null) {
            await recordChallengeFailure(challenge);
            return res.status(400).json({ message: "Invalid verification code" });
        }

        const recoveryCodes = generateRecoveryCodes();
        await TotpChallenge.deleteOne({ _id: challenge._id });
        user.totpEnabled = true;
        user.accountStatus = "active";
        user.lastTotpStep = step;
        user.recoveryCodeHashes = recoveryCodes.map((code) =>
            hashSecret(code.toLowerCase())
        );
        user.setupCodeHash = undefined;
        user.setupCodeExpiresAt = undefined;
        await user.save();
        await createAuthChallenge(
            res,
            user,
            "complete_enrollment",
            ENROLLMENT_CHALLENGE_TTL_MS
        );
        res.json({ enabled: true, recoveryCodes });
    } catch (error) {
        console.error("Two-factor setup could not be enabled:", error);
        res.status(500).json({ message: "Could not enable two-factor authentication" });
    }
};

export const completeTotpEnrollment = async (req, res) => {
    try {
        const challenge = req.authChallenge;
        const user = await User.findById(challenge.user);
        if (!user || user.accountStatus !== "active" || !user.totpEnabled) {
            clearTotpChallengeCookie(res);
            return res.status(401).json({ message: "Two-factor enrollment is incomplete" });
        }

        const consumed = await TotpChallenge.deleteOne({ _id: challenge._id });
        if (consumed.deletedCount !== 1) {
            clearTotpChallengeCookie(res);
            return res.status(401).json({ message: "Enrollment confirmation expired" });
        }
        await issueUserSession(req, res, user);
    } catch (error) {
        console.error("Two-factor enrollment completion failed:", error);
        res.status(500).json({ message: "Could not finish two-factor enrollment" });
    }
};

export const verifySetupCode = async (req, res) => {
    try {
        const challenge = req.authChallenge;
        const user = await User.findById(challenge.user)
            .select("+setupCodeHash +setupCodeExpiresAt");
        if (
            typeof req.body?.code !== "string" ||
            !user?.setupCodeHash ||
            !user.setupCodeExpiresAt ||
            user.setupCodeExpiresAt <= new Date() ||
            !matchesHash(req.body.code.trim(), user.setupCodeHash)
        ) {
            await recordChallengeFailure(challenge);
            return res.status(401).json({ message: "Invalid or expired setup code" });
        }

        user.setupCodeHash = undefined;
        user.setupCodeExpiresAt = undefined;
        await user.save();
        await createAuthChallenge(
            res,
            user,
            "enroll",
            ENROLLMENT_CHALLENGE_TTL_MS
        );
        res.json({ enrollmentRequired: true });
    } catch (error) {
        console.error("Staff setup-code verification failed:", error);
        res.status(500).json({ message: "Could not verify the setup code" });
    }
};

export const disableTotp = async (req, res) => {
    res.status(403).json({
        message: "Two-factor authentication is required and cannot be disabled"
    });
};

export const getProfile = async (req, res) => {
    const user = await User.findById(req.user.id).select("-password");
    res.json(user);
};

export const getCurrentSession = (req, res) => {
    res.json({
        _id: req.user._id,
        username: req.user.username,
        email: req.user.email,
        role: req.user.role,
        flatNumber: req.user.flatNumber || null,
        intercomEnabled: req.user.intercomEnabled,
        intercomAccess: req.user.intercomAccess,
        session: getSessionMetadata(req.session)
    });
};

export const logoutUser = async (req, res) => {
    try {
        await revokeCurrentSession(req);
        const challengeToken = req.cookies?.[TOTP_CHALLENGE_COOKIE_NAME];
        if (typeof challengeToken === "string") {
            await TotpChallenge.deleteOne({ tokenHash: hashSecret(challengeToken) });
        }
        clearSessionCookie(res);
        clearTotpChallengeCookie(res);
        res.status(200).json({ message: "Logged out" });
    } catch (error) {
        clearSessionCookie(res);
        clearTotpChallengeCookie(res);
        console.error("User logout failed:", error);
        res.status(500).json({ message: "Logout failed" });
    }
};

export const refreshSessionActivity = (req, res) => {
    res.json({ session: getSessionMetadata(req.session) });
};
