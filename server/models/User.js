import mongoose from "mongoose";

export const USER_ROLES = Object.freeze(["staff", "resident", "committee", "admin"]);

const userSchema = new mongoose.Schema(
{
    username: {
        type: String,
        required: true,
        unique: true,
        trim: true
    },

    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true
    },

    password: {
        type: String,
        required: true
    }
,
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
    }
,
    intercomEnabled: {
        type: Boolean,
        default: false
    }
,
    intercomAccess: {
        type: Boolean,
        default: false
    }
},
{
    timestamps: true
});

export default mongoose.model("User", userSchema)