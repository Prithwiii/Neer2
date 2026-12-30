import User from "../models/User.js";

export const normalizeUserValue = (field, value) => {
    const text = String(value ?? "").trim();
    return field === "email" ? text.toLowerCase() : text;
};

const loadUsers = async (projection) => {
    const query = User.find({});
    if (projection) query.select(projection);
    return query.exec();
};

export const findUserByEmail = async (email, projection) => {
    const normalizedEmail = normalizeUserValue("email", email);
    const users = await loadUsers(projection);
    return users.find(
        (user) => normalizeUserValue("email", user.email) === normalizedEmail
    ) || null;
};

export const findUserByEmailOrUsername = async (email, username, projection) => {
    const normalizedEmail = normalizeUserValue("email", email);
    const normalizedUsername = normalizeUserValue("username", username);
    const users = await loadUsers(projection);
    return users.find(
        (user) =>
            normalizeUserValue("email", user.email) === normalizedEmail ||
            normalizeUserValue("username", user.username) === normalizedUsername
    ) || null;
};
