import test from "node:test";
import assert from "node:assert/strict";
import { hmac } from "../utils/hmac.js";

test("HMAC-SHA1 matches the RFC 2202 test vector", () => {
    const key = Buffer.alloc(20, 0x0b);

    assert.equal(
        hmac("sha1", key, "Hi There").toString("hex"),
        "b617318655057264e28bc0b6fb378c8ef146be00"
    );
});

test("HMAC supports SHA-256 for message-integrity uses", () => {
    assert.equal(
        hmac("sha256", "key", "The quick brown fox jumps over the lazy dog").toString(
            "hex"
        ),
        "f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8"
    );
});