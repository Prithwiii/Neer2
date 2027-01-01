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
import { decryptBundle, encryptFields } from "../services/eciesService.js";

// Add each feature here when it moves to ECC.
const features = [
    {
        name: "building locations",
        model: BuildingLocation,
        scope: locationScope,
        fields: ENCRYPTED_LOCATION_FIELDS
    },
    {
        name: "contacts",
        model: Contact,
        scope: contactScope,
        fields: ENCRYPTED_CONTACT_FIELDS
    },
    {
        name: "garages",
        model: Garage,
        scope: garageScope,
        fields: ENCRYPTED_GARAGE_FIELDS
    },
    {
        name: "garage bookings",
        model: GarageBooking,
        scope: bookingScope,
        fields: ENCRYPTED_BOOKING_FIELDS,
        // bookings without a purpose have nothing to encrypt
        filter: { purpose: { $nin: ["", null] } }
    },
    {
        name: "books",
        model: Book,
        scope: bookScope,
        fields: ENCRYPTED_BOOK_FIELDS,
        // only present while the book is borrowed
        optional: ENCRYPTED_LOAN_FIELDS
    },
    {
        name: "spaces and facilities",
        model: Resource,
        scope: resourceScope,
        fields: ENCRYPTED_RESOURCE_FIELDS
    },
    {
        name: "space bookings",
        model: Booking,
        scope: spaceBookingScope,
        fields: ENCRYPTED_SPACE_BOOKING_FIELDS,
        filter: { purpose: { $nin: ["", null] } }
    }
];

// Converts records that are still plain text, or in the earlier format with one
// `encryptedData` object, into one encrypted string per field.
const migrateFeature = async ({ name, model, scope, fields, filter, optional = [] }) => {
    const notEncryptedPerField = filter ?? {
        $or: [
            { encryptedData: { $exists: true } },
            { [fields[0]]: { $exists: true } }
        ]
    };
    let migrated = 0;

    for await (const document of model.collection.find(notEncryptedPerField)) {
        const isBundle = Boolean(document.encryptedData);
        // already in the new format
        if (!isBundle && String(document[fields[0]]).startsWith("ECIES-P256$")) {
            continue;
        }

        const values = isBundle
            ? await decryptBundle(scope(document), document._id, document.encryptedData)
            : Object.fromEntries(
                  [...fields, ...optional.filter((field) => document[field])].map(
                      (field) => {
                          const value = document[field] ?? "";
                          return [
                              field,
                              value instanceof Date ? value.toISOString() : String(value)
                          ];
                      }
                  )
              );
        const result = await model.collection.updateOne(
            { _id: document._id },
            {
                $set: await encryptFields(scope(document), document._id, values),
                $unset: { encryptedData: "" }
            }
        );
        migrated += result.modifiedCount;
    }

    console.log(`${name}: encrypted ${migrated} existing record(s).`);
};

if (!process.argv.includes("--confirm")) {
    console.error(
        "This migration changes stored records. Back up MongoDB, stop the server, then rerun with --confirm."
    );
    process.exitCode = 1;
} else if (!process.env.MONGO_URI) {
    console.error("MONGO_URI is required to migrate existing feature data.");
    process.exitCode = 1;
} else {
    try {
        await mongoose.connect(process.env.MONGO_URI);
        for (const feature of features) await migrateFeature(feature);
    } catch (error) {
        console.error(`ECC data migration failed: ${error.message}`);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
}
