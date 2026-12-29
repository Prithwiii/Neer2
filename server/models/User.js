import mongoose from "mongoose";
import {
    decryptUserField,
    encryptUserField,
    getUserDataLookup,
    isUserDataCryptoInitialized
} from "../services/userDataCrypto.js";

const protectedFields = ["username", "email", "flatNumber"];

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
            lowercase: true
        },
        password: {
            type: String,
            required: true
        },
        role: {
            type: String,
            enum: ["staff", "resident", "committee"],
            default: "resident"
        },
        flatNumber: {
            type: String,
            trim: true,
            uppercase: true,
            required: function () {
                return this.role !== "staff";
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

userSchema.index(
    { usernameIndex: 1 },
    { unique: true, name: "username_lookup_unique" }
);
userSchema.index(
    { emailIndex: 1 },
    { unique: true, name: "email_lookup_unique" }
);
userSchema.index(
    { flatNumberIndex: 1 },
    { sparse: true, name: "flat_number_lookup" }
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
            this.set(
                `${field}Index`,
                value ? getUserDataLookup(field, value) : undefined
            );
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
