import "dotenv/config";
import "../config/dns.js";

import mongoose from "mongoose";
import Contact, {
    ENCRYPTED_CONTACT_FIELDS,
    contactScope
} from "../models/Contact.js";
import BuildingLocation, {
    ENCRYPTED_LOCATION_FIELDS,
    locationScope
} from "../models/BuildingLocation.js";
import Resource, { ENCRYPTED_RESOURCE_FIELDS, resourceScope } from "../models/Resource.js";
import Booking, {
    ENCRYPTED_SPACE_BOOKING_FIELDS,
    spaceBookingScope
} from "../models/Booking.js";
import Book, {
    ENCRYPTED_BOOK_FIELDS,
    ENCRYPTED_LOAN_FIELDS,
    bookScope
} from "../models/Book.js";
import Garage, { ENCRYPTED_GARAGE_FIELDS, garageScope } from "../models/Garage.js";
import GarageBooking, {
    ENCRYPTED_BOOKING_FIELDS,
    bookingScope
} from "../models/GarageBooking.js";
import { decryptFields, encryptFields } from "../services/eciesService.js";

// Add each feature here when it moves to ECC.
const features = [
    ["building locations", BuildingLocation, locationScope, ENCRYPTED_LOCATION_FIELDS],
    ["contacts", Contact, contactScope, ENCRYPTED_CONTACT_FIELDS],
    ["garages", Garage, garageScope, ENCRYPTED_GARAGE_FIELDS],
    ["garage bookings", GarageBooking, bookingScope, ENCRYPTED_BOOKING_FIELDS],
    ["books", Book, bookScope, ENCRYPTED_BOOK_FIELDS, ENCRYPTED_LOAN_FIELDS],
    ["spaces and facilities", Resource, resourceScope, ENCRYPTED_RESOURCE_FIELDS],
    ["space bookings", Booking, spaceBookingScope, ENCRYPTED_SPACE_BOOKING_FIELDS]
];

if (!process.argv.includes("--confirm")) {
    console.error(
        "This rewrites encrypted records with the active key. Back up MongoDB, stop the server, then rerun with --confirm."
    );
    process.exitCode = 1;
} else if (!process.env.MONGO_URI) {
    console.error("MONGO_URI is required to re-encrypt feature data.");
    process.exitCode = 1;
} else {
    try {
        await mongoose.connect(process.env.MONGO_URI);
        for (const [name, model, getScope, required, optional = []] of features) {
            const documents = model.collection.find({});
            let reencrypted = 0;

            for await (const document of documents) {
                const fields = [
                    ...required,
                    ...optional.filter((field) => document[field])
                ];
                // an empty booking purpose is not encrypted
                if (fields.every((field) => !document[field])) continue;
                const scope = getScope(document);
                const values = await decryptFields(
                    scope,
                    document._id,
                    document,
                    fields
                );
                await model.collection.updateOne(
                    { _id: document._id },
                    { $set: await encryptFields(scope, document._id, values) }
                );
                reencrypted += 1;
            }
            console.log(`${name}: re-encrypted ${reencrypted} record(s).`);
        }
    } catch (error) {
        console.error(`ECC re-encryption failed: ${error.message}`);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
}
