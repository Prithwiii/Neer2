import mongoose from "mongoose";

export const EXPENSE_CATEGORIES = [
    "Food",
    "Bills",
    "Transport",
    "Health",
    "Education",
    "Shopping",
    "Other"
];

const familyExpenseSchema = new mongoose.Schema(
    {
        // the sheet this expense belongs to, access is always checked against it
        sheet: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "FamilySheet",
            required: true,
            index: true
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

export default mongoose.model("FamilyExpense", familyExpenseSchema);
