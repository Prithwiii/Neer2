import test from "node:test";
import assert from "node:assert/strict";

import {
    canDeleteHousehelpPosting,
    canEditHousehelpPosting,
    canEditFamilyExpense,
    getFamilySheetAccess,
    upsertProposalVote
} from "../utils/featureAccess.js";
import {
    selectBillsForMonth,
    summarizeExpenses,
    maintenanceStatus,
    maintenanceReminders
} from "../utils/featureOperations.js";
import Bill from "../models/Bill.js";
import Proposal from "../models/proposal.js";
import FamilySheet from "../models/FamilySheet.js";
import FamilyExpense from "../models/FamilyExpense.js";
import Maintenance from "../models/Maintenance.js";
import Complaint from "../models/Complaint.js";
import Notice from "../models/Notice.js";
import Alert from "../models/Alert.js";
import HousehelpPosting from "../models/HousehelpPosting.js";
import Guest from "../models/Guest.js";
import LostFoundPost from "../models/LostFoundPost.js";
import EncryptedKeyring from "../models/EncryptedKeyring.js";
import User from "../models/User.js";

test("sensitive feature values have no plaintext model paths", () => {
    const models = [
        [Bill, ["name", "amount", "category", "dueDate", "month", "status", "paidDate", "note", "recurring"]],
        [Proposal, ["title", "description", "type", "votes"]],
        [FamilySheet, ["name", "description", "members"]],
        [FamilyExpense, ["title", "amount", "category", "date", "month", "note", "addedBy"]],
        [Maintenance, ["itemName", "category", "lastServiced", "intervalDays", "nextMaintenance", "notes"]],
        [Complaint, ["title", "description", "flatNumber"]],
        [Notice, ["title", "description", "category"]],
        [Alert, ["title", "message", "severity", "type", "source", "externalId"]],
        [HousehelpPosting, ["residentName", "flatNumber", "hours", "mobileNumber"]],
        [Guest, ["residentName", "flatNumber", "visitDate", "guestName", "guestPhone"]],
        [LostFoundPost, ["type", "itemName", "category", "date", "location", "description", "image"]]
    ];

    for (const [model, plaintextFields] of models) {
        assert.ok(model.schema.path("encryptedData"));
        for (const field of plaintextFields) {
            assert.equal(model.schema.path(field), undefined, `${model.modelName}.${field}`);
        }
    }
});

test("MongoDB keyring model stores only the encrypted payload", () => {
    assert.ok(EncryptedKeyring.schema.path("encryptedData"));
    assert.equal(EncryptedKeyring.schema.path("keys"), undefined);
    assert.equal(EncryptedKeyring.schema.path("privateKey"), undefined);
});

test("user lookup fields are retained without symmetric database indexes", () => {
    for (const field of ["usernameIndex", "emailIndex", "flatNumberIndex"]) {
        assert.ok(User.schema.path(field));
    }
    assert.deepEqual(User.schema.indexes(), []);
});

test("admin accounts are valid without a flat while resident and committee accounts require one", async () => {
    const account = {
        username: "test-user",
        email: "test-user@example.com",
        password: "password-hash"
    };
    const admin = new User({ ...account, role: "admin" });
    const staff = new User({ ...account, role: "staff" });
    const resident = new User({ ...account, role: "resident" });
    const committee = new User({ ...account, role: "committee" });

    await assert.doesNotReject(() => admin.validate());
    await assert.doesNotReject(() => staff.validate());
    await assert.rejects(
        () => resident.validate(),
        (error) => error.name === "ValidationError" && error.errors.flatNumber?.kind === "required"
    );
    await assert.rejects(
        () => committee.validate(),
        (error) => error.name === "ValidationError" && error.errors.flatNumber?.kind === "required"
    );
});

test("staff activation accounts may start without passwords but remain pending 2FA", async () => {
    const staff = new User({
        username: "pending-staff",
        email: "pending-staff@example.com",
        role: "staff",
        accountStatus: "pending_2fa",
        activationCodeHash: "one-way-hash"
    });

    test("admin accounts require 2FA enrollment without a forced password reset", async () => {
        const admin = new User({
            username: "seed-admin",
            email: "seed-admin@example.com",
            password: "configured-seed-password",
            role: "admin"
        });

        await assert.doesNotReject(() => admin.validate());
        assert.equal(admin.accountStatus, "pending_2fa");
        assert.equal(admin.totpEnabled, false);
        assert.equal(User.schema.path("mustChangePassword"), undefined);
    });

    await assert.doesNotReject(() => staff.validate());
    assert.equal(staff.accountStatus, "pending_2fa");
    assert.equal(staff.totpEnabled, false);
});

test("family sheet access remains limited to owner and listed members", () => {
    const sheet = {
        owner: { _id: "owner-id" }
    };

    assert.deepEqual(getFamilySheetAccess(sheet, ["member-id"], "owner-id"), {
        isOwner: true,
        isMember: false,
        canAccess: true
    });
    assert.deepEqual(getFamilySheetAccess(sheet, ["member-id"], "member-id"), {
        isOwner: false,
        isMember: true,
        canAccess: true
    });
    assert.equal(
        getFamilySheetAccess(sheet, ["member-id"], "outsider-id").canAccess,
        false
    );
    assert.equal(canEditFamilyExpense(false, "author-id", "author-id"), true);
    assert.equal(canEditFamilyExpense(true, "author-id", "owner-id"), true);
    assert.equal(canEditFamilyExpense(false, "author-id", "member-id"), false);
});

test("househelp postings can be edited by their owner and deleted by owners or committee", () => {
    const owner = { _id: "resident-1", role: "resident" };
    const otherResident = { _id: "resident-2", role: "resident" };

    assert.equal(canEditHousehelpPosting("resident-1", owner), true);
    assert.equal(canEditHousehelpPosting("resident-1", otherResident), false);
    assert.equal(canDeleteHousehelpPosting("resident-1", owner), true);
    assert.equal(
        canDeleteHousehelpPosting("resident-1", {
            _id: "committee-1",
            role: "committee"
        }),
        true
    );
    assert.equal(
        canDeleteHousehelpPosting("resident-1", {
            _id: "admin-1",
            role: "admin"
        }),
        true
    );
    assert.equal(canDeleteHousehelpPosting("resident-1", otherResident), false);
});

test("a resident changing a vote updates their existing vote", () => {
    const votes = [{ resident: "resident-1", vote: "Yes" }];

    upsertProposalVote(votes, "resident-1", "No");
    upsertProposalVote(votes, "resident-2", "Yes");

    assert.deepEqual(votes, [
        { resident: "resident-1", vote: "No" },
        { resident: "resident-2", vote: "Yes" }
    ]);
});

test("bill month selection and decrypted expense totals preserve feature summaries", () => {
    const bills = [
        { month: "2026-09", name: "Power" },
        { month: "2026-10", name: "Water" }
    ];
    assert.deepEqual(selectBillsForMonth(bills, "2026-09"), [bills[0]]);

    const { monthlyExpenses, summary } = summarizeExpenses(
        [
            {
                month: "2026-09",
                date: "2026-09-10",
                amount: 12.35,
                category: "Food",
                createdAt: new Date("2026-09-10T12:00:00Z")
            },
            {
                month: "2026-09",
                date: "2026-09-08",
                amount: 7.65,
                category: "Bills",
                createdAt: new Date("2026-09-08T12:00:00Z")
            },
            {
                month: "2026-08",
                date: "2026-08-31",
                amount: 5,
                category: "Food",
                createdAt: new Date("2026-08-31T12:00:00Z")
            }
        ],
        "2026-09"
    );

    assert.equal(monthlyExpenses.length, 2);
    assert.equal(summary.monthTotal, 20);
    assert.equal(summary.monthCount, 2);
    assert.equal(summary.allTimeTotal, 25);
    assert.equal(summary.allTimeCount, 3);
    assert.deepEqual(summary.categoryTotals, { Food: 12.35, Bills: 7.65 });
});

test("maintenance reminders preserve due and overdue scheduling", () => {
    const today = new Date(2026, 8, 10, 12);

    assert.equal(maintenanceStatus(new Date(2026, 8, 9), today), "Overdue");
    assert.equal(maintenanceStatus(new Date(2026, 8, 17), today), "Due");
    assert.equal(maintenanceStatus(new Date(2026, 8, 18), today), "Upcoming");
    assert.deepEqual(
        maintenanceReminders([
            { status: "Overdue" },
            { status: "Due" },
            { status: "Upcoming" }
        ]),
        [{ status: "Overdue" }, { status: "Due" }]
    );
});
