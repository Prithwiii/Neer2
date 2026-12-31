import Garage, { ENCRYPTED_GARAGE_FIELDS, garageScope } from "../models/Garage.js";
import { ENCRYPTED_BOOKING_FIELDS, bookingScope } from "../models/GarageBooking.js";
import { decryptRecords, encryptFields } from "./eciesService.js";

export const createEncryptedGarage = async (values) => {
  const garage = new Garage();
  const plain = Object.fromEntries(
    ENCRYPTED_GARAGE_FIELDS.map((field) => [field, String(values[field] ?? "").trim()])
  );
  garage.set(await encryptFields(garageScope(), garage._id, plain));
  await garage.save();
  return { _id: garage._id, ...plain };
};

// Damaged or unencrypted garages are left out. The result is sorted by name
// here because the database only sees ciphertext.
export const decryptGarages = async (garages) => {
  const values = await decryptRecords(garages, garageScope, ENCRYPTED_GARAGE_FIELDS);
  return garages
    .map((garage, index) => values[index] && { _id: garage._id, ...values[index] })
    .filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
};

export const encryptPurpose = async (booking, purpose) => {
  const text = String(purpose ?? "").trim();
  if (!text) return "";
  const encrypted = await encryptFields(bookingScope(booking), booking._id, { purpose: text });
  return encrypted.purpose;
};

// Returns plain objects with `purpose` and a populated `garage` decrypted.
export const decryptBookings = async (bookings) => {
  const withPurpose = bookings.filter((booking) => booking.purpose);
  const purposes = await decryptRecords(withPurpose, bookingScope, ENCRYPTED_BOOKING_FIELDS);
  const purposeById = new Map(
    withPurpose.map((booking, index) => [String(booking._id), purposes[index]?.purpose])
  );
  const garages = await decryptGarages(
    bookings.map((booking) => booking.garage).filter((garage) => garage?.name)
  );
  const garageById = new Map(garages.map((garage) => [String(garage._id), garage]));

  return bookings.map((booking) => {
    const plain = booking.toObject();
    plain.purpose = purposeById.get(String(booking._id)) ?? "";
    if (booking.garage?.name) {
      const garage = garageById.get(String(booking.garage._id));
      plain.garage = garage
        ? { _id: garage._id, name: garage.name, slotNumber: garage.slotNumber }
        : null;
    }
    return plain;
  });
};
