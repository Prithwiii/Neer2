import {
    ENCRYPTED_LOCATION_FIELDS,
    locationScope
} from "../models/BuildingLocation.js";
import { decryptRecords, encryptFields } from "./eciesService.js";

// Sets the encrypted text fields. Call after floor, category and flatNumber are
// set, because they are part of the integrity tag.
export const setLocationText = async (location, values) => {
    location.set(
        await encryptFields(
            locationScope(location),
            location._id,
            Object.fromEntries(
                ENCRYPTED_LOCATION_FIELDS.map((field) => [
                    field,
                    String(values[field] ?? "").trim()
                ])
            )
        )
    );
};

// Returns plain objects. Damaged or unencrypted locations are left out.
export const decryptLocations = async (locations) => {
    const values = await decryptRecords(locations, locationScope, ENCRYPTED_LOCATION_FIELDS);
    return locations
        .map((location, index) => values[index] && { ...location.toObject(), ...values[index] })
        .filter(Boolean);
};

export const decryptLocation = async (location) => (await decryptLocations([location]))[0];
