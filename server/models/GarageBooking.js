import mongoose from "mongoose";

// An empty purpose stays empty, anything else is stored as ECIES ciphertext.
export const ENCRYPTED_BOOKING_FIELDS = ["purpose"];

export const bookingScope = ({ bookedBy }) => `garage-bookings/${bookedBy}`;

const garageBookingSchema = new mongoose.Schema(
  {
    garage: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Garage",
      required: true,
    },
    bookedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    startDate: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date,
      required: true,
    },
    purpose: { type: String, default: "", trim: true },
    status: {
      type: String,
      enum: ["confirmed", "cancelled"],
      default: "confirmed",
    },
  },
  { timestamps: true }
);

export default mongoose.model("GarageBooking", garageBookingSchema);
