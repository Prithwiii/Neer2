import mongoose from "mongoose";

import FamilySheet from "../models/FamilySheet.js";
import FamilyExpense, { EXPENSE_CATEGORIES } from "../models/FamilyExpense.js";
import User from "../models/User.js";
import {
    decryptFeatureData,
    encryptFeatureData
} from "../services/keyManagement.js";
import {
    canEditFamilyExpense,
    getFamilySheetAccess
} from "../utils/featureAccess.js";
import { summarizeExpenses } from "../utils/featureOperations.js";

// only the username and flat number are ever sent back, never the email
const PERSON_FIELDS = "username flatNumber";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_PATTERN = /^\d{4}-\d{2}$/;

// money is kept to two decimals so totals never drift
const round2 = (value) => Math.round(value * 100) / 100;

const presentSheet = async (sheet, extra = {}) => {
    const stored = sheet.toObject ? sheet.toObject() : sheet;
    const { encryptedData, ...metadata } = stored;
    const data = await decryptFeatureData(encryptedData);
    const memberIds = data.members || [];
    const memberAccounts = memberIds.length
        ? await User.find({ _id: { $in: memberIds } }).select(PERSON_FIELDS)
        : [];
    const accountsById = new Map(
        memberAccounts.map((member) => [member._id.toString(), member])
    );
    return {
        ...metadata,
        ...data,
        members: memberIds
            .map((memberId) => accountsById.get(memberId.toString()))
            .filter(Boolean),
        ...extra
    };
};

const presentExpense = async (expense) => {
    const stored = expense.toObject ? expense.toObject() : expense;
    const { encryptedData, ...metadata } = stored;
    const data = await decryptFeatureData(encryptedData);
    const addedBy = await User.findById(data.addedBy).select(PERSON_FIELDS);
    return {
        ...metadata,
        ...data,
        addedBy
    };
};

// Loads a sheet and checks the signed in user is allowed to see it. Everything
// that touches a sheet or its expenses goes through here, so a user outside the
// family can never reach another family's data.
const loadSheetForUser = async (sheetId, user) => {
    if (!mongoose.Types.ObjectId.isValid(sheetId)) {
        return { status: 404, message: "Family expense sheet not found" };
    }

    const sheet = await FamilySheet.findById(sheetId)
        .populate("owner", PERSON_FIELDS);

    if (!sheet) {
        return { status: 404, message: "Family expense sheet not found" };
    }

    const data = await decryptFeatureData(sheet.encryptedData);
    data.members = data.members || [];
    const { isOwner, canAccess } = getFamilySheetAccess(
        sheet,
        data.members,
        user._id
    );

    if (!canAccess) {
        // a 404 rather than a 403 so outsiders cannot even confirm the sheet exists
        return { status: 404, message: "Family expense sheet not found" };
    }

    return { sheet, isOwner, data };
};

// validates the fields shared by creating and renaming a sheet
const readSheetInput = (body) => {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const description =
        typeof body.description === "string" ? body.description.trim() : "";

    if (!name) {
        return { error: "Family name is required" };
    }

    if (name.length > 60) {
        return { error: "Family name must be 60 characters or less" };
    }

    if (description.length > 300) {
        return { error: "Description must be 300 characters or less" };
    }

    return { values: { name, description } };
};

// validates the fields shared by adding and editing an expense
const readExpenseInput = (body) => {
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const note = typeof body.note === "string" ? body.note.trim() : "";
    const category = body.category === undefined ? "Other" : body.category;
    const date = typeof body.date === "string" ? body.date.trim() : "";
    const amount = Number(body.amount);

    if (!title) {
        return { error: "Expense name is required" };
    }

    if (title.length > 60) {
        return { error: "Expense name must be 60 characters or less" };
    }

    if (!Number.isFinite(amount) || amount <= 0) {
        return { error: "Amount must be a number greater than 0" };
    }

    if (amount > 10000000) {
        return { error: "Amount is too large" };
    }

    if (!EXPENSE_CATEGORIES.includes(category)) {
        return { error: "A valid category is required" };
    }

    if (!DATE_PATTERN.test(date) || Number.isNaN(Date.parse(date))) {
        return { error: "A valid date is required" };
    }

    if (note.length > 300) {
        return { error: "Note must be 300 characters or less" };
    }

    return {
        values: {
            title,
            amount: round2(amount),
            category,
            date,
            // the month is derived from the date so the two can never disagree
            month: date.slice(0, 7),
            note
        }
    };
};

// GET the sheets the signed in user owns or has been given access to
export const getFamilySheets = async (req, res) => {
    try {
        const allSheets = await FamilySheet.find()
            .populate("owner", PERSON_FIELDS)
            .sort({ createdAt: -1 });
        const sheets = [];
        for (const sheet of allSheets) {
            const data = await decryptFeatureData(sheet.encryptedData);
            if (getFamilySheetAccess(sheet, data.members, req.user._id).canAccess) {
                sheets.push({ sheet, data });
            }
        }

        if (sheets.length === 0) {
            return res.status(200).json([]);
        }

        const storedExpenses = await FamilyExpense.find({
            sheet: { $in: sheets.map(({ sheet }) => sheet._id) }
        });
        const totalsBySheet = new Map();
        for (const expense of storedExpenses) {
            const data = await decryptFeatureData(expense.encryptedData);
            const key = expense.sheet.toString();
            const summary = totalsBySheet.get(key) || { total: 0, count: 0 };
            summary.total += Number(data.amount);
            summary.count += 1;
            totalsBySheet.set(key, summary);
        }

        const results = await Promise.all(sheets.map(async ({ sheet, data }) => {
            const summary = totalsBySheet.get(sheet._id.toString());
            return presentSheet(sheet, {
                isOwner: sheet.owner._id.toString() === req.user._id.toString(),
                totalAmount: summary ? round2(summary.total) : 0,
                expenseCount: summary ? summary.count : 0
            });
        }));
        res.status(200).json(results);
    } catch (error) {
        console.error("Error fetching family expense sheets:", error);
        res.status(500).json({
            message: "Failed to fetch family expense sheets"
        });
    }
};

// POST a new family expense sheet, the creator becomes its owner
export const createFamilySheet = async (req, res) => {
    try {
        const { error, values } = readSheetInput(req.body);

        if (error) {
            return res.status(400).json({ message: error });
        }

        const sheet = await FamilySheet.create({
            encryptedData: await encryptFeatureData({ ...values, members: [] }),
            owner: req.user._id
        });

        await sheet.populate("owner", PERSON_FIELDS);

        res.status(201).json({
            ...(await presentSheet(sheet)),
            isOwner: true,
            totalAmount: 0,
            expenseCount: 0
        });
    } catch (error) {
        console.error("Error creating family expense sheet:", error);
        res.status(500).json({
            message: "Failed to create the family expense sheet"
        });
    }
};

// GET one sheet, only for the owner and the members with access
export const getFamilySheet = async (req, res) => {
    try {
        const access = await loadSheetForUser(req.params.sheetId, req.user);

        if (access.status) {
            return res.status(access.status).json({ message: access.message });
        }

        res.status(200).json(await presentSheet(access.sheet, {
            isOwner: access.isOwner
        }));
    } catch (error) {
        console.error("Error fetching family expense sheet:", error);
        res.status(500).json({
            message: "Failed to fetch the family expense sheet"
        });
    }
};

// PUT the sheet name and description, owner only
export const updateFamilySheet = async (req, res) => {
    try {
        const access = await loadSheetForUser(req.params.sheetId, req.user);

        if (access.status) {
            return res.status(access.status).json({ message: access.message });
        }

        if (!access.isOwner) {
            return res.status(403).json({
                message: "Only the sheet owner can manage the sheet"
            });
        }

        const { error, values } = readSheetInput(req.body);

        if (error) {
            return res.status(400).json({ message: error });
        }

        access.sheet.encryptedData = await encryptFeatureData({
            ...values,
            members: access.data.members
        });
        await access.sheet.save();

        res.status(200).json(await presentSheet(access.sheet, { isOwner: true }));
    } catch (error) {
        console.error("Error updating family expense sheet:", error);
        res.status(500).json({
            message: "Failed to update the family expense sheet"
        });
    }
};

// DELETE a sheet along with every expense on it, owner only
export const deleteFamilySheet = async (req, res) => {
    try {
        const access = await loadSheetForUser(req.params.sheetId, req.user);

        if (access.status) {
            return res.status(access.status).json({ message: access.message });
        }

        if (!access.isOwner) {
            return res.status(403).json({
                message: "Only the sheet owner can delete the sheet"
            });
        }

        await FamilyExpense.deleteMany({ sheet: access.sheet._id });
        await access.sheet.deleteOne();

        res.status(200).json({ message: "Family expense sheet deleted" });
    } catch (error) {
        console.error("Error deleting family expense sheet:", error);
        res.status(500).json({
            message: "Failed to delete the family expense sheet"
        });
    }
};

// GET the accounts the owner can still add to the sheet, owner only
export const getAvailableMembers = async (req, res) => {
    try {
        const access = await loadSheetForUser(req.params.sheetId, req.user);

        if (access.status) {
            return res.status(access.status).json({ message: access.message });
        }

        if (!access.isOwner) {
            return res.status(403).json({
                message: "Only the sheet owner can manage members"
            });
        }

        const alreadyOnSheet = [
            access.sheet.owner._id,
            ...access.data.members
        ];

        const filter = {
            role: { $ne: "staff" },
            _id: { $nin: alreadyOnSheet }
        };

        const search =
            typeof req.query.search === "string" ? req.query.search.trim() : "";

        if (search) {
            // escaped so a search like "10-A" is treated as plain text
            const safe = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            const pattern = new RegExp(safe, "i");
            const residents = await User.find(filter).select(PERSON_FIELDS);
            const matches = residents
                .filter((resident) =>
                    pattern.test(resident.username) ||
                    pattern.test(resident.flatNumber || "")
                )
                .sort((left, right) =>
                    left.username.localeCompare(right.username)
                )
                .slice(0, 20);
            return res.status(200).json(matches);
        }

        const residents = await User.find(filter)
            .select(PERSON_FIELDS);
        residents.sort((left, right) =>
            left.username.localeCompare(right.username)
        );

        res.status(200).json(residents.slice(0, 20));
    } catch (error) {
        console.error("Error fetching available family members:", error);
        res.status(500).json({
            message: "Failed to fetch the resident list"
        });
    }
};

// POST a resident onto the sheet, owner only
export const addFamilyMember = async (req, res) => {
    try {
        const access = await loadSheetForUser(req.params.sheetId, req.user);

        if (access.status) {
            return res.status(access.status).json({ message: access.message });
        }

        if (!access.isOwner) {
            return res.status(403).json({
                message: "Only the sheet owner can add members"
            });
        }

        const { userId } = req.body;

        if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
            return res.status(400).json({
                message: "Select a resident to add"
            });
        }

        if (access.sheet.owner._id.toString() === userId) {
            return res.status(400).json({
                message: "The owner already has access to this sheet"
            });
        }

        const alreadyAdded = access.data.members.some(
            (member) => member.toString() === userId
        );

        if (alreadyAdded) {
            return res.status(400).json({
                message: "That resident is already on this sheet"
            });
        }

        if (access.data.members.length >= 15) {
            return res.status(400).json({
                message: "A sheet can hold at most 15 members"
            });
        }

        const resident = await User.findOne({
            _id: userId,
            role: { $ne: "staff" }
        });

        if (!resident) {
            return res.status(400).json({
                message: "That resident is not a valid account"
            });
        }

        access.data.members.push(resident._id.toString());
        access.sheet.encryptedData = await encryptFeatureData(access.data);
        await access.sheet.save();

        res.status(200).json(await presentSheet(access.sheet, { isOwner: true }));
    } catch (error) {
        console.error("Error adding a family member:", error);
        res.status(500).json({
            message: "Failed to add the family member"
        });
    }
};

// DELETE a member's access to the sheet, owner only
export const removeFamilyMember = async (req, res) => {
    try {
        const access = await loadSheetForUser(req.params.sheetId, req.user);

        if (access.status) {
            return res.status(access.status).json({ message: access.message });
        }

        if (!access.isOwner) {
            return res.status(403).json({
                message: "Only the sheet owner can remove members"
            });
        }

        const { userId } = req.params;

        const isMember = access.data.members.some(
            (member) => member.toString() === userId
        );

        if (!isMember) {
            return res.status(404).json({
                message: "That member is not on this sheet"
            });
        }

        // the expenses they already added stay on the sheet, only their access goes
        access.data.members = access.data.members.filter(
            (member) => member.toString() !== userId
        );

        access.sheet.encryptedData = await encryptFeatureData(access.data);
        await access.sheet.save();

        res.status(200).json(await presentSheet(access.sheet, { isOwner: true }));
    } catch (error) {
        console.error("Error removing a family member:", error);
        res.status(500).json({
            message: "Failed to remove the family member"
        });
    }
};

// GET the expenses on a sheet for one month, plus the summary figures
export const getFamilyExpenses = async (req, res) => {
    try {
        const access = await loadSheetForUser(req.params.sheetId, req.user);

        if (access.status) {
            return res.status(access.status).json({ message: access.message });
        }

        const month =
            typeof req.query.month === "string" ? req.query.month.trim() : "";

        if (month && !MONTH_PATTERN.test(month)) {
            return res.status(400).json({
                message: "Month must use the format 2026-09"
            });
        }

        const storedExpenses = await FamilyExpense.find({
            sheet: access.sheet._id
        })
            .populate("addedBy", PERSON_FIELDS)
            .sort({ createdAt: -1 });
        const allExpenses = await Promise.all(storedExpenses.map(presentExpense));
        const { monthlyExpenses, summary } = summarizeExpenses(allExpenses, month);

        res.status(200).json({
            expenses: monthlyExpenses,
            summary
        });
    } catch (error) {
        console.error("Error fetching family expenses:", error);
        res.status(500).json({
            message: "Failed to fetch the family expenses"
        });
    }
};

// POST a new expense, any member of the sheet can add one
export const createFamilyExpense = async (req, res) => {
    try {
        const access = await loadSheetForUser(req.params.sheetId, req.user);

        if (access.status) {
            return res.status(access.status).json({ message: access.message });
        }

        const { error, values } = readExpenseInput(req.body);

        if (error) {
            return res.status(400).json({ message: error });
        }

        const expense = await FamilyExpense.create({
            sheet: access.sheet._id,
            encryptedData: await encryptFeatureData({
                ...values,
                addedBy: req.user._id.toString()
            })
        });

        res.status(201).json(await presentExpense(expense));
    } catch (error) {
        console.error("Error creating a family expense:", error);
        res.status(500).json({
            message: "Failed to add the expense"
        });
    }
};

// Loads an expense and checks the user may change it. Following the same rule
// the househelp postings use: the person who added it, or the sheet owner.
const loadExpenseForUser = async (expenseId, user) => {
    if (!mongoose.Types.ObjectId.isValid(expenseId)) {
        return { status: 404, message: "Expense not found" };
    }

    const expense = await FamilyExpense.findById(expenseId);

    if (!expense) {
        return { status: 404, message: "Expense not found" };
    }

    const access = await loadSheetForUser(expense.sheet.toString(), user);

    if (access.status) {
        return { status: 404, message: "Expense not found" };
    }

    const data = await decryptFeatureData(expense.encryptedData);
    if (!canEditFamilyExpense(access.isOwner, data.addedBy, user._id)) {
        return {
            status: 403,
            message:
                "Only the person who added this expense or the sheet owner can change it"
        };
    }

    return { expense, data };
};

// PUT an existing expense
export const updateFamilyExpense = async (req, res) => {
    try {
        const found = await loadExpenseForUser(req.params.expenseId, req.user);

        if (found.status) {
            return res.status(found.status).json({ message: found.message });
        }

        const { error, values } = readExpenseInput(req.body);

        if (error) {
            return res.status(400).json({ message: error });
        }

        found.expense.encryptedData = await encryptFeatureData({
            ...values,
            addedBy: found.data.addedBy
        });
        await found.expense.save();

        res.status(200).json(await presentExpense(found.expense));
    } catch (error) {
        console.error("Error updating a family expense:", error);
        res.status(500).json({
            message: "Failed to save the expense"
        });
    }
};

// DELETE an expense
export const deleteFamilyExpense = async (req, res) => {
    try {
        const found = await loadExpenseForUser(req.params.expenseId, req.user);

        if (found.status) {
            return res.status(found.status).json({ message: found.message });
        }

        await found.expense.deleteOne();

        res.status(200).json({ message: "Expense deleted" });
    } catch (error) {
        console.error("Error deleting a family expense:", error);
        res.status(500).json({
            message: "Failed to delete the expense"
        });
    }
};
