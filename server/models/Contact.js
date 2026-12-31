import mongoose from "mongoose";

export const CONTACT_CATEGORIES = ["emergency", "staff", "committee", "other"];

const contactSchema = new mongoose.Schema(
  {
    // Kept readable so contacts can be filtered. It is still covered by the
    // integrity tag, see contactScope.
    category: {
      type: String,
      enum: CONTACT_CATEGORIES,
      required: true,
      lowercase: true,
      trim: true,
    },
    // the account that added the contact, only it may change a personal one
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    // each of these is stored as an ECIES ciphertext string
    name: { type: String, required: true },
    phone: { type: String, required: true },
    designation: { type: String, required: true },
  },
  {
    timestamps: true,
  }
);

// The owner is part of the integrity tag, so changing createdBy directly in the
// database makes the record fail verification instead of handing it over.
export const ENCRYPTED_CONTACT_FIELDS = ["name", "phone", "designation"];

export const contactScope = ({ category, createdBy }) =>
  createdBy ? `contacts/${category}/${createdBy}` : `contacts/${category}`;

export default mongoose.model("Contact", contactSchema);
