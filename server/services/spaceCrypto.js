import {
    ENCRYPTED_SPACE_BOOKING_FIELDS,
    spaceBookingScope
} from "../models/Booking.js";
import { ENCRYPTED_RESOURCE_FIELDS, resourceScope } from "../models/Resource.js";
import { decryptRecords, encryptFields } from "./eciesService.js";

// Sets the encrypted text fields on a resource. Call after setting category.
export const setResourceText = async (resource, { name, description }) => {
    resource.set(
        await encryptFields(resourceScope(resource), resource._id, {
            name: String(name).trim(),
            description: String(description ?? "").trim()
        })
    );
};

// Damaged or unencrypted records are left out. Sorted here because the
// database only sees ciphertext.
export const decryptResources = async (resources) => {
    const values = await decryptRecords(resources, resourceScope, ENCRYPTED_RESOURCE_FIELDS);
    return resources
        .map((resource, index) => values[index] && { ...resource.toObject(), ...values[index] })
        .filter(Boolean)
        .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
};

export const decryptResource = async (resource) => (await decryptResources([resource]))[0];

export const encryptSpacePurpose = async (booking, purpose) => {
    const text = String(purpose ?? "").trim();
    if (!text) return "";
    const encrypted = await encryptFields(spaceBookingScope(booking), booking._id, {
        purpose: text
    });
    return encrypted.purpose;
};

// Returns plain objects with `purpose` and a populated `resource` decrypted.
export const decryptSpaceBookings = async (bookings) => {
    const withPurpose = bookings.filter((booking) => booking.purpose);
    const purposes = await decryptRecords(
        withPurpose,
        spaceBookingScope,
        ENCRYPTED_SPACE_BOOKING_FIELDS
    );
    const purposeById = new Map(
        withPurpose.map((booking, index) => [String(booking._id), purposes[index]?.purpose])
    );
    const resources = await decryptResources(
        bookings.map((booking) => booking.resource).filter((resource) => resource?.category)
    );
    const resourceById = new Map(resources.map((item) => [String(item._id), item]));

    return bookings.map((booking) => ({
        ...booking.toObject(),
        purpose: purposeById.get(String(booking._id)) ?? "",
        resource: booking.resource?.category
            ? resourceById.get(String(booking.resource._id)) ?? null
            : booking.resource
    }));
};
