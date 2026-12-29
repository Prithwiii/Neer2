import test from "node:test";
import assert from "node:assert/strict";
import { sha256 } from "../utils/sha256.js";

test("custom SHA-256 matches standard known digests", () => {
    assert.equal(
        sha256(Buffer.alloc(0)).toString("hex"),
        "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
    );
    assert.equal(
        sha256(Buffer.from("abc")).toString("hex"),
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
});
