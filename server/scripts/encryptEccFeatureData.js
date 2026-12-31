import "dotenv/config";
import "../config/dns.js";

import mongoose from "mongoose";
import Contact, {
    ENCRYPTED_CONTACT_FIELDS,
    contactScope
} from "../models/Contact.js";
import { decryptBundle, encryptFields } from "../services/eciesService.js";

// Add each feature here when it moves to ECC.
const features = [
    {
        name: "contacts",
        model: Contact,
        scope: contactScope,
        fields: ENCRYPTED_CONTACT_FIELDS
    }
];

// Converts records that are still plain text, or in the earlier format with one
// `encryptedData` object, into one encrypted string per field.
const migrateFeature = async ({ name, model, scope, fields }) => {
    const notEncryptedPerField = {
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
                  fields.map((field) => [field, String(document[field] ?? "")])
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
