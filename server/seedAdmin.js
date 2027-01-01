import User from "./models/User.js";
import { hashPassword } from "./utils/hashPassword.js";
import { initializeUserDataCrypto } from "./services/userDataCrypto.js";
import { runSeed } from "./utils/runSeed.js";
import {
    findUserByEmailOrUsername,
    normalizeUserValue
} from "./utils/userLookup.js";

const ADMIN_USERNAME = "NEER_ADMIN_0";
const ADMIN_EMAIL = "ADMIN0@NEER.COM".toLowerCase();

const seedAdmin = async () => {
    const password = process.env.ADMIN_PASS_NEER;
    if (typeof password !== "string" || !password.trim()) {
        throw new Error("ADMIN_PASS_NEER must be set to seed the admin account");
    }

    await initializeUserDataCrypto();

    const existingUser = await findUserByEmailOrUsername(
        ADMIN_EMAIL,
        ADMIN_USERNAME,
        "username email role accountStatus totpEnabled"
    );

    if (existingUser) {
        if (
            normalizeUserValue("email", existingUser.email) === ADMIN_EMAIL &&
            existingUser.username === ADMIN_USERNAME &&
            existingUser.role === "admin"
        ) {
            const admin = await User.findById(existingUser._id)
                .select("+totpSecret");
            const isEnrolled = admin.totpEnabled && admin.totpSecret;
            admin.accountStatus = isEnrolled ? "active" : "pending_2fa";
            await admin.save();
            console.log("Seed admin account already exists.");
            return;
        }

        throw new Error(
            "The admin username or email belongs to a different account; resolve the conflict before seeding."
        );
    }

    await User.create({
        username: ADMIN_USERNAME,
        email: ADMIN_EMAIL,
        password: await hashPassword(password),
        role: "admin",
        accountStatus: "pending_2fa",
        totpEnabled: false
    });

    console.log("Seed admin account created.");
};

await runSeed("Admin account", seedAdmin);
