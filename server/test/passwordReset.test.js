import test from "node:test";
import assert from "node:assert/strict";
import PasswordResetRequest from "../models/PasswordResetRequest.js";
import {
    hashResetCode,
    matchesPasswordResetIdentity
} from "../utils/passwordReset.js";

test("password reset requests persist only a code hash and allow one pending request per user", () => {
    assert.equal(PasswordResetRequest.schema.path("resetCode"), undefined);
    assert.equal(PasswordResetRequest.schema.path("resetCodeHash").options.select, false);
    assert.equal(PasswordResetRequest.schema.path("resetCodeExpiresAt").options.select, false);

    assert.ok(
        PasswordResetRequest.schema.indexes().some(([fields, options]) =>
            fields.user === 1 &&
            options.unique === true &&
            options.partialFilterExpression?.status === "pending"
        )
    );
    assert.ok(
        PasswordResetRequest.schema.indexes().some(([fields, options]) =>
            fields.resetCodeHash === 1 &&
            options.unique === true &&
            options.sparse === true
        )
    );
});

test("reset request identity requires a matching resident or committee account", () => {
    const user = {
        username: "Resident One",
        flatNumber: "10-A",
        email: "resident@example.com",
        role: "resident"
    };

    assert.equal(
        matchesPasswordResetIdentity(user, {
            username: " resident one ",
            flatNumber: "10-a",
            email: "RESIDENT@example.com"
        }),
        true
    );
    assert.equal(
        matchesPasswordResetIdentity(user, {
            username: "Resident One",
            flatNumber: "11-A",
            email: "resident@example.com"
        }),
        false
    );
    assert.equal(
        matchesPasswordResetIdentity(
            { ...user, role: "committee" },
            {
                username: "Resident One",
                flatNumber: "10-A",
                email: "resident@example.com"
            }
        ),
        true
    );
    assert.equal(
        matchesPasswordResetIdentity({ ...user, role: "staff" }, user),
        false
    );
});

test("reset codes are stored as one-way hashes", () => {
    const code = "r4nd0m_One-Time-Code";
    const hash = hashResetCode(code);

    assert.match(hash, /^[a-f0-9]{64}$/);
    assert.notEqual(hash, code);
    assert.equal(hashResetCode(code), hash);
});
