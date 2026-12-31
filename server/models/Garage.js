import mongoose from "mongoose";

// The text fields are stored as ECIES ciphertext strings.
export const ENCRYPTED_GARAGE_FIELDS = [
  "name",
  "slotNumber",
  "description",
  "owner", // e.g., unit like '10-A'
  "contactNo",
];

export const garageScope = () => "garages";

const garageSchema = new mongoose.Schema(
  Object.fromEntries(
    ENCRYPTED_GARAGE_FIELDS.map((field) => [field, { type: String, required: true }])
  ),
  { timestamps: true }
);

export default mongoose.model("Garage", garageSchema);
