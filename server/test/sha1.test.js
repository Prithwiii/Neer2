import test from "node:test";
import assert from "node:assert/strict";
import { sha1 } from "../utils/sha1.js";

test("SHA-1 matches standard known digests", () => {
    assert.equal(
        sha1(Buffer.alloc(0)).toString("hex"),
        "da39a3ee5e6b4b0d3255bfef95601890afd80709"
    );
    assert.equal(
        sha1(Buffer.from("abc")).toString("hex"),
        "a9993e364706816aba3e25717850c26c9cd0d89d"
    );
});