console.log("auth routes loaded");

import User, { USER_ROLES } from "../models/User.js";
import BuildingLocation from "../models/BuildingLocation.js";
import generateToken from "../utils/generateToken.js";
import { hashPassword, comparePassword } from "../utils/hashPassword.js";
import { RSA_OAEP_MAX_BYTES } from "../services/userDataCrypto.js";
import {
    findUserByEmail,
    findUserByEmailOrUsername,
    normalizeUserValue
} from "../utils/userLookup.js";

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

        res.status(201).json({
            _id: user._id,
            username: user.username,
            email: user.email,
            role: user.role,
            flatNumber: user.flatNumber || null,
            token: generateToken(user._id)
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
            "username email password role flatNumber intercomEnabled intercomAccess"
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

        res.status(200).json({
            _id: user._id,
            username: user.username,
            email: user.email,
            role: user.role,
            flatNumber: user.flatNumber || null,
            intercomEnabled: user.intercomEnabled,
            intercomAccess: user.intercomAccess,
            token: generateToken(user._id)
        });
    } catch (error) {
        console.error("User login failed:", error);
        res.status(500).json({
            message: "Login failed"
        });
    }
};

export const getProfile = async (req, res) => {
    const user = await User.findById(req.user.id).select("-password");
    res.json(user);
};
