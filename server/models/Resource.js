import mongoose from "mongoose";

// Stored as ECIES ciphertext strings.
export const ENCRYPTED_RESOURCE_FIELDS = ["name", "description"];

// category stays readable for filtering; it is covered by the integrity tag
export const resourceScope = ({ category }) => `resources/${category}`;

const resourceSchema = new mongoose.Schema(
    {
        name: { type: String, required: true },

        category: {
            type: String,
            enum: ["space", "facility"],
            required: true
        },

        description: { type: String, required: true }
    },
    {
        timestamps: true
    }
);

export default mongoose.model("Resource", resourceSchema);
