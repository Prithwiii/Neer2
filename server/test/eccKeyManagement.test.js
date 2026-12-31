import test from "node:test";
import assert from "node:assert/strict";
import {
    createEccKeyring,
    getEccPublicKeyDistribution,
    readEccKeyring,
    rewrapEccKeyring,
    rotateEccKeyring,
    unwrapEccKeyring,
    wrapEccKeyring
} from "../services/eccKeyManagement.js";
import {
    decryptFields,
    decryptRecords,
    encryptFields
} from "../services/eciesService.js";
import EncryptedKeyring from "../models/EncryptedKeyring.js";
import { generateEccKeyPair } from "../utils/ecc/keyPair.js";
import { generateRsaKeyPair } from "../utils/rsa.js";

const contact = { name: "Rakib", phone: "01757348678" };
const FIELDS = ["name", "phone"];
const rootPair = generateRsaKeyPair({ bits: 1024, keyId: "root-v1" });
const rootKeyring = { activeKeyId: "root-v1", keys: [rootPair] };

// Replaces MongoDB with one in-memory document, so no database is needed.
const useMemoryStore = (t) => {
    const store = { document: null };
    t.mock.method(EncryptedKeyring, "findById", () => ({
        lean: async () => structuredClone(store.document)
    }));
    t.mock.method(EncryptedKeyring, "create", async (document) => {
        if (store.document) {
            throw Object.assign(new Error("duplicate"), { code: 11000 });
        }
        store.document = structuredClone(document);
    });
    t.mock.method(EncryptedKeyring, "updateOne", async (_filter, { $set }) => {
        Object.assign(store.document, structuredClone($set));
        return { matchedCount: 1 };
    });
    t.mock.method(console, "error", () => {});
    process.env.RSA_KEYRING_ROOT_KEYS = JSON.stringify(rootKeyring);
    return store;
};

test("the stored ECC keyring hides private keys and detects changes", () => {
    const pair = generateEccKeyPair({ keyId: "ecc-v1" });
    const keyring = { activeKeyId: "ecc-v1", keys: [pair] };
    const wrapped = wrapEccKeyring(keyring, rootKeyring);

    assert.ok(!JSON.stringify(wrapped).includes(pair.privateKey.d));
    assert.deepEqual(unwrapEccKeyring(wrapped, rootKeyring), keyring);

    const blocks = [...wrapped.blocks];
    [blocks[0], blocks[1]] = [blocks[1], blocks[0]];
    assert.throws(
        () => unwrapEccKeyring({ ...wrapped, blocks }, rootKeyring),
        /integrity check/
    );
    assert.throws(
        () => unwrapEccKeyring({ ...wrapped, tag: undefined }, rootKeyring),
        /integrity check/
    );

    const otherRoot = generateRsaKeyPair({ bits: 1024, keyId: "root-v1" });
    assert.throws(
        () => unwrapEccKeyring(wrapped, { activeKeyId: "root-v1", keys: [otherRoot] }),
        /integrity check/
    );
});

test("setup refuses to replace existing ECC keys", async (t) => {
    useMemoryStore(t);
    await assert.rejects(readEccKeyring(), { code: "ECC_KEYRING_NOT_FOUND" });
    const keyId = await createEccKeyring();
    await assert.rejects(createEccKeyring(), /already exist/);
    assert.equal((await readEccKeyring()).activeKeyId, keyId);
});

test("each field is encrypted and tied to its field, scope and ID", async (t) => {
    useMemoryStore(t);
    await createEccKeyring();
    const stored = await encryptFields("contacts/staff", "1", contact);
    const read = (scope, id, document) =>
        decryptFields(scope, id, document, FIELDS);

    for (const field of FIELDS) {
        assert.match(stored[field], /^ECIES-P256\$1\$ecc-[^$]+\$[A-Za-z0-9+/=]+$/);
        assert.ok(!stored[field].includes(contact[field]));
    }
    assert.deepEqual(await read("contacts/staff", "1", stored), contact);
    await assert.rejects(read("contacts/staff", "2", stored), /Invalid/);
    await assert.rejects(read("contacts/emergency", "1", stored), /Invalid/);
    await assert.rejects(
        read("contacts/staff", "1", { name: stored.phone, phone: stored.name }),
        /Invalid/
    );
    await assert.rejects(
        read("contacts/staff", "1", { ...stored, name: "Rakib" }),
        /Invalid/
    );
});

test("old records still open after rotation and root key change", async (t) => {
    useMemoryStore(t);
    const oldKeyId = await createEccKeyring();
    const oldRecord = await encryptFields("contacts/staff", "1", contact);
    const newKeyId = await rotateEccKeyring();
    const newRecord = await encryptFields("contacts/staff", "2", contact);

    assert.ok(oldRecord.name.includes(oldKeyId));
    assert.ok(newRecord.name.includes(newKeyId));
    assert.deepEqual((await readEccKeyring()).keys.map((key) => key.version), [1, 2]);

    const newRoot = generateRsaKeyPair({ bits: 1024, keyId: "root-v2" });
    process.env.RSA_KEYRING_ROOT_KEYS = JSON.stringify({
        activeKeyId: "root-v2",
        keys: [rootPair, newRoot]
    });
    await rewrapEccKeyring();
    process.env.RSA_KEYRING_ROOT_KEYS = JSON.stringify({
        activeKeyId: "root-v2",
        keys: [newRoot]
    });
    for (const [id, record] of [["1", oldRecord], ["2", newRecord]]) {
        assert.deepEqual(
            await decryptFields("contacts/staff", id, record, FIELDS),
            contact
        );
    }
});

test("one damaged record does not hide the others", async (t) => {
    useMemoryStore(t);
    await createEccKeyring();
    const good = await encryptFields("contacts/staff", "1", contact);
    const results = await decryptRecords(
        [{ _id: "1", ...good }, { _id: "2", ...good }, { _id: "3" }],
        () => "contacts/staff",
        FIELDS
    );
    assert.deepEqual(results, [contact, null, null]);
});

test("public key distribution never includes private keys", async (t) => {
    useMemoryStore(t);
    await createEccKeyring();
    const distribution = await getEccPublicKeyDistribution();
    assert.equal(distribution.keys.length, 1);
    assert.ok(!JSON.stringify(distribution).includes("privateKey"));
});
