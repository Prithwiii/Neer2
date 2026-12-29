import mongoose from "mongoose";

// A family expense sheet is private to the people listed on it: the owner who
// created it, plus the members the owner has given access to. Expenses live in
// their own collection and point back here through FamilyExpense.sheet.

const familySheetSchema = new mongoose.Schema(
    {
        // whoever created the sheet, they act as its admin
        owner: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        encryptedData: {
            type: mongoose.Schema.Types.Mixed,
            required: true
        }
    },
    {
        timestamps: true
    }
);

export default mongoose.model("FamilySheet", familySheetSchema);
