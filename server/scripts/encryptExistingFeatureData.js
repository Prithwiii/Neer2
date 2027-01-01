import "dotenv/config";
import "../config/dns.js";

import mongoose from "mongoose";
import { encryptFeatureData } from "../services/keyManagement.js";
import Bill from "../models/Bill.js";
import FamilyExpense from "../models/FamilyExpense.js";
import FamilySheet from "../models/FamilySheet.js";
import Maintenance from "../models/Maintenance.js";
import Proposal from "../models/proposal.js";
import Complaint from "../models/Complaint.js";
import Notice from "../models/Notice.js";
import Alert from "../models/Alert.js";
import HousehelpPosting from "../models/HousehelpPosting.js";
import Guest from "../models/Guest.js";
import LostFoundPost from "../models/LostFoundPost.js";

const features = [
    {
        name: "bills",
        model: Bill,
        fields: ["name", "amount", "category", "dueDate", "month", "status", "paidDate", "note", "recurring"]
    },
    {
        name: "proposals",
        model: Proposal,
        fields: ["title", "description", "type", "votes"]
    },
    {
        name: "family sheets",
        model: FamilySheet,
        fields: ["name", "description", "members"]
    },
    {
        name: "family expenses",
        model: FamilyExpense,
        fields: ["title", "amount", "category", "date", "month", "note", "addedBy"]
    },
    {
        name: "maintenance items",
        model: Maintenance,
        fields: ["itemName", "category", "lastServiced", "intervalDays", "nextMaintenance", "notes"]
    },
    {
        name: "complaints",
        model: Complaint,
        fields: ["title", "description", "flatNumber"]
    },
    {
        name: "notices",
        model: Notice,
        fields: ["title", "description", "category"]
    },
    {
        name: "alerts",
        model: Alert,
        fields: ["title", "message", "severity", "type", "source", "externalId"]
    },
    {
        name: "househelp postings",
        model: HousehelpPosting,
        fields: ["residentName", "flatNumber", "hours", "mobileNumber"]
    },
    {
        name: "guest registrations",
        model: Guest,
        fields: ["residentName", "flatNumber", "visitDate", "guestName", "guestPhone"]
    },
    {
        name: "lost and found posts",
        model: LostFoundPost,
        fields: ["type", "itemName", "category", "date", "location", "description", "image"]
    }
];

const migrateFeature = async ({ name, model, fields }) => {
    const legacy = model.collection.find({ encryptedData: { $exists: false } });
    let migrated = 0;

    for await (const document of legacy) {
        const payload = Object.fromEntries(
            fields
                .filter((field) => Object.hasOwn(document, field))
                .map((field) => [field, document[field]])
        );
        const unset = Object.fromEntries(fields.map((field) => [field, ""]));
        const result = await model.collection.updateOne(
            { _id: document._id, encryptedData: { $exists: false } },
            {
                $set: { encryptedData: await encryptFeatureData(payload) },
                $unset: unset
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
        console.error(`RSA data migration failed: ${error.message}`);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
}
