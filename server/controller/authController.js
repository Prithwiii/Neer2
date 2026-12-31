console.log("auth routes loaded");

import { createHash, randomBytes } from "node:crypto";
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

const clearTotpChallengeCookie = (res) => {
    res.clearCookie(
        TOTP_CHALLENGE_COOKIE_NAME,
        getTotpChallengeCookieOptions(undefined)
    );
};

const issueUserSession = async (req, res, user) => {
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
        session: getSessionMetadata(session)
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
            flatNumber: normalizedFlatNumber
        });

        await BuildingLocation.updateOne(
            {
                category: "Flat",
                flatNumber: normalizedFlatNumber
            },
            { $set: { state: "Occupied" } }
        );

        const { token, session } = await createUserSession(user._id);
        await revokeCurrentSession(req);
        clearTotpChallengeCookie(res);
        setSessionCookie(res, token, session.expiresAt);
        res.status(201).json({
            _id: user._id,
            username: user.username,
            email: user.email,
            role: user.role,
            flatNumber: user.flatNumber || null,
            session: getSessionMetadata(session)
        });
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
        const user = await findUserByEmail(
            normalizedEmail,
            "username email password role flatNumber intercomEnabled intercomAccess totpEnabled +totpSecret"
        );
        if (!user) {
            return res.status(401).json({
                message: "Invalid credentials"
            });
        }

        const isMatch = await comparePassword(password, user.password);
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

        if (user.totpEnabled) {
            const token = randomBytes(32).toString("base64url");
            await TotpChallenge.create({
                user: user._id,
                tokenHash: createHash("sha256").update(token).digest("hex"),
                expiresAt: new Date(Date.now() + TOTP_CHALLENGE_TTL_MS)
            });
            res.cookie(
                TOTP_CHALLENGE_COOKIE_NAME,
                token,
                getTotpChallengeCookieOptions(TOTP_CHALLENGE_TTL_MS)
            );
            return res.status(200).json({ totpRequired: true });
        }

        await issueUserSession(req, res, user);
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

        const tokenHash = createHash("sha256").update(token).digest("hex");
        const challenge = await TotpChallenge.findOneAndUpdate(
            {
                tokenHash,
                expiresAt: { $gt: new Date() },
                attempts: { $lt: TOTP_CHALLENGE_MAX_ATTEMPTS }
            },
            { $inc: { attempts: 1 } },
            { new: true }
        );
        if (!challenge) {
            clearTotpChallengeCookie(res);
            return res.status(401).json({
                message: "Verification expired. Sign in again."
            });
        }

        const user = await User.findById(challenge.user).select("+totpSecret");
        const step = user?.totpEnabled
            ? verifyTotp(user.totpSecret, req.body?.code)
            : null;
        if (step === null) {
            return res.status(401).json({ message: "Invalid verification code" });
        }

        const consumed = await TotpChallenge.deleteOne({ _id: challenge._id });
        if (consumed.deletedCount !== 1) {
            return res.status(401).json({ message: "Verification code already used" });
        }

        const updated = await User.updateOne(
            {
                _id: user._id,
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
        const user = await User.findById(req.user.id).select("+totpSecret");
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
        const user = await User.findById(req.user.id).select("+totpSecret");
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
            return res.status(400).json({ message: "Invalid verification code" });
        }

        user.totpEnabled = true;
        user.lastTotpStep = step;
        await user.save();
        res.json({ enabled: true });
    } catch (error) {
        console.error("Two-factor setup could not be enabled:", error);
        res.status(500).json({ message: "Could not enable two-factor authentication" });
    }
};

export const disableTotp = async (req, res) => {
    try {
        const { password, code } = req.body ?? {};
        if (typeof password !== "string" || !password || typeof code !== "string") {
            return res.status(400).json({
                message: "Password and authenticator code are required"
            });
        }

        const user = await User.findById(req.user.id)
            .select("+password +totpSecret");
        if (!user) {
            return res.status(404).json({ message: "Account not found" });
        }
        if (!user.totpEnabled || !user.totpSecret) {
            return res.status(409).json({
                message: "Two-factor authentication is not enabled"
            });
        }

        const passwordMatches = await comparePassword(password, user.password);
        if (!passwordMatches || verifyTotp(user.totpSecret, code) === null) {
            return res.status(401).json({
                message: "Password or authenticator code is invalid"
            });
        }

        user.totpEnabled = false;
        user.totpSecret = null;
        await user.save();
        res.json({ enabled: false });
    } catch (error) {
        console.error("Two-factor authentication could not be disabled:", error);
        res.status(500).json({ message: "Could not disable two-factor authentication" });
    }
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
        clearSessionCookie(res);
        res.status(200).json({ message: "Logged out" });
    } catch (error) {
        clearSessionCookie(res);
        console.error("User logout failed:", error);
        res.status(500).json({ message: "Logout failed" });
    }
};

export const refreshSessionActivity = (req, res) => {
    res.json({ session: getSessionMetadata(req.session) });
};
