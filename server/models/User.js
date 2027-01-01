import mongoose from "mongoose";
import {
    decryptUserField,
    encryptUserField,
    isUserDataCryptoInitialized
} from "../services/userDataCrypto.js";

const protectedFields = ["username", "email", "flatNumber", "totpSecret"];

export const USER_ROLES = Object.freeze(["staff", "resident", "committee", "admin"]);

const userSchema = new mongoose.Schema(
    {
        username: {
            type: String,
            required: true,
            trim: true
        },
        email: {
            type: String,
            required: true,
            lowercase: true,
            trim: true
        },
        password: {
            type: String,
            required: function () {
                return !this.activationCodeHash;
            }
        },
        role: {
            type: String,
            enum: USER_ROLES,
            default: "resident"
        },
        flatNumber: {
            type: String,
            trim: true,
            uppercase: true,
            required: function () {
                return this.role === "resident" || this.role === "committee";
            },
            match: [/^\d+-[A-Z]$/, "Flat number must use the format 10-A"]
        },
        intercomEnabled: {
            type: Boolean,
            default: false
        },
        intercomAccess: {
            type: Boolean,
            default: false
        },
        totpSecret: {
            type: String,
            select: false
        },
        totpEnabled: {
            type: Boolean,
            default: false
        },
        accountStatus: {
            type: String,
            enum: ["pending_2fa", "active"],
            default: "pending_2fa"
        },
        activationCodeHash: {
            type: String,
            select: false
        },
        activationCodeExpiresAt: {
            type: Date,
            select: false
        },
        setupCodeHash: {
            type: String,
            select: false
        },
        setupCodeExpiresAt: {
            type: Date,
            select: false
        },
        recoveryCodeHashes: {
            type: [String],
            default: [],
            select: false
        },
        tokenVersion: {
            type: Number,
            default: 0
        },
        lastTotpStep: {
            type: Number,
            default: -1
        },
        usernameIndex: {
            type: String,
            select: false
        },
        emailIndex: {
            type: String,
            select: false
        },
        flatNumberIndex: {
            type: String,
            select: false
        }
    },
    {
        timestamps: true,
        autoIndex: false
    }
);

userSchema.pre("init", function (rawDocument) {
    for (const field of protectedFields) {
        if (rawDocument[field] !== undefined && rawDocument[field] !== null) {
            rawDocument[field] = decryptUserField(field, rawDocument[field]);
        }
    }
});

userSchema.pre("save", function () {
    if (!isUserDataCryptoInitialized()) {
        throw new Error("User-data crypto must be initialized before saving users");
    }

    const originals = {};
    for (const field of protectedFields) {
        if (this.isNew || this.isModified(field)) {
            const value = this.get(field);
            originals[field] = value;
            this._doc[field] = encryptUserField(field, value);
            this.markModified(field);
        }
    }

    if (Object.keys(originals).length > 0) {
        this.$locals.userDataPlaintext = originals;
    }
});

const restorePlaintext = (document) => {
    const originals = document.$locals.userDataPlaintext;
    if (!originals) return;

    for (const [field, value] of Object.entries(originals)) {
        document._doc[field] = value;
    }
    delete document.$locals.userDataPlaintext;
};

userSchema.post("save", function (document) {
    restorePlaintext(document);
});

userSchema.post("save", function (error, document, next) {
    restorePlaintext(document);
    next(error);
});

export default mongoose.model("User", userSchema);
