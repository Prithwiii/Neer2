import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";

const SALT_BYTES = 16;

const hashSha256 = (password, salt) =>
    createHash("sha256")
        .update(`${salt}:${password}`, "utf8")
        .digest("hex");

export const hashPassword = async (password) => {
    const salt = randomBytes(SALT_BYTES).toString("hex");
    return `sha256$${salt}$${hashSha256(password, salt)}`;
};

export const comparePassword = async (password, storedHash) => {
    const sha256Match =
        /^sha256\$([a-f0-9]{32})\$([a-f0-9]{64})$/.exec(storedHash);
    if (sha256Match) {
        const [, salt, expectedDigest] = sha256Match;
        const actualDigest = Buffer.from(hashSha256(password, salt), "hex");
        return timingSafeEqual(actualDigest, Buffer.from(expectedDigest, "hex"));
    }

    if (/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(storedHash)) {
        return bcrypt.compare(password, storedHash);
    }

    return false;
};