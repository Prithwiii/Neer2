import "dotenv/config";
import "../config/dns.js";

import mongoose from "mongoose";
import { decryptFeatureData, encryptFeatureData } from "../services/keyManagement.js";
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

const models = [
    ["bills", Bill],
    ["proposals", Proposal],
    ["family sheets", FamilySheet],
    ["family expenses", FamilyExpense],
    ["maintenance items", Maintenance],
    ["complaints", Complaint],
    ["notices", Notice],
    ["alerts", Alert],
    ["househelp postings", HousehelpPosting],
    ["guest registrations", Guest],
    ["lost and found posts", LostFoundPost]
];

if (!process.argv.includes("--confirm")) {
    console.error(
        "This migration rewrites encrypted records. Back up MongoDB, then rerun with --confirm."
    );
    process.exitCode = 1;
} else if (!process.env.MONGO_URI) {
    console.error("MONGO_URI is required to rotate encrypted feature data.");
    process.exitCode = 1;
} else {
    try {
        await mongoose.connect(process.env.MONGO_URI);
        for (const [name, model] of models) {
            const documents = model.collection.find({
                encryptedData: { $exists: true }
            });
            let reencrypted = 0;

            for await (const document of documents) {
                const data = await decryptFeatureData(document.encryptedData);
                const encryptedData = await encryptFeatureData(data);
                await model.collection.updateOne(
                    { _id: document._id },
                    { $set: { encryptedData } }
                );
                reencrypted += 1;
            }
            console.log(`${name}: re-encrypted ${reencrypted} record(s).`);
        }
    } catch (error) {
        console.error(`RSA key rotation failed: ${error.message}`);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
}
