import User from "../models/User.js";
import { RSA_OAEP_MAX_BYTES } from "../services/userDataCrypto.js";
import { hashPassword } from "../utils/hashPassword.js";
import {
    findUserByEmail,
    findUserByEmailOrUsername
} from "../utils/userLookup.js";

const MANAGEABLE_ROLES = ["resident", "committee"];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ACCOUNT_FIELDS = "username email role flatNumber";

export const getAccounts = async (req, res) => {
    try {
        const users = await User.find().select(ACCOUNT_FIELDS);
        users.sort((left, right) => left.username.localeCompare(right.username));

        res.status(200).json(users);
    } catch (error) {
        console.error("Failed to load accounts:", error);
        res.status(500).json({ message: "Failed to load accounts" });
    }
};

export const updateAccountRole = async (req, res) => {
    try {
        const { email, role } = req.body ?? {};
        if (typeof email !== "string" || !email.trim() || !MANAGEABLE_ROLES.includes(role)) {
            return res.status(400).json({
                message: "A valid email and resident or committee role are required"
            });
        }

        const normalizedEmail = email.trim().toLowerCase();
        if (!EMAIL_PATTERN.test(normalizedEmail)) {
            return res.status(400).json({ message: "Enter a valid email address" });
        }

        const user = await findUserByEmail(normalizedEmail);
        if (!user) {
            return res.status(404).json({ message: "Account not found" });
        }
        if (!MANAGEABLE_ROLES.includes(user.role)) {
            return res.status(409).json({
                message: "Staff and admin roles cannot be reassigned here"
            });
        }

        user.role = role;
        await user.save();

        res.status(200).json({
            message: "Account role updated",
            user: {
                _id: user._id,
                username: user.username,
                email: user.email,
                role: user.role,
                flatNumber: user.flatNumber || null
            }
        });
    } catch (error) {
        if (error?.name === "ValidationError") {
            return res.status(400).json({ message: "Account role update is invalid" });
        }

        console.error("Failed to update account role:", error);
        res.status(500).json({ message: "Failed to update account role" });
    }
};

export const createStaffAccount = async (req, res) => {
    try {
        const { username, email, password } = req.body ?? {};
        if (
            typeof username !== "string" ||
            !username.trim() ||
            typeof email !== "string" ||
            !email.trim() ||
            typeof password !== "string" ||
            !password.trim()
        ) {
            return res.status(400).json({
                message: "Username, email, and an initial password are required"
            });
        }

        const normalizedEmail = email.trim().toLowerCase();
        if (!EMAIL_PATTERN.test(normalizedEmail)) {
            return res.status(400).json({ message: "Enter a valid email address" });
        }

        const normalizedUsername = username.trim();
        if (
            [normalizedUsername, normalizedEmail]
                .some((value) => Buffer.byteLength(value, "utf8") > RSA_OAEP_MAX_BYTES)
        ) {
            return res.status(400).json({
                message: `Profile fields must be ${RSA_OAEP_MAX_BYTES} bytes or fewer`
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
            role: "staff"
        });

        res.status(201).json({
            message: "Staff account created. Share the initial password securely.",
            user: {
                _id: user._id,
                username: user.username,
                email: user.email,
                role: user.role,
                flatNumber: null
            }
        });
    } catch (error) {
        if (error?.code === 11000) {
            return res.status(409).json({
                message: "An account with that email or username already exists"
            });
        }
        if (error?.name === "ValidationError") {
            return res.status(400).json({ message: "Staff account details are invalid" });
        }

        console.error("Failed to create staff account:", error);
        res.status(500).json({ message: "Failed to create staff account" });
    }
};
