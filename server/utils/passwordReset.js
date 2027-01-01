import { createHash } from "node:crypto";
import { normalizeUserValue } from "./userLookup.js";

export const ELIGIBLE_PASSWORD_RESET_ROLES = Object.freeze([
    "resident",
    "committee"
]);

export const hashResetCode = (code) =>
    createHash("sha256").update(code, "utf8").digest("hex");

export const matchesPasswordResetIdentity = (
    user,
    { username, flatNumber, email }
) =>
    ELIGIBLE_PASSWORD_RESET_ROLES.includes(user.role) &&
    normalizeUserValue("username", user.username).toLowerCase() ===
        normalizeUserValue("username", username).toLowerCase() &&
    normalizeUserValue("flatNumber", user.flatNumber).toUpperCase() ===
        normalizeUserValue("flatNumber", flatNumber).toUpperCase() &&
    normalizeUserValue("email", user.email) ===
        normalizeUserValue("email", email);
