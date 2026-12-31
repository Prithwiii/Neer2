import test from "node:test";
import assert from "node:assert/strict";
import { hmac } from "../utils/hmac.js";
import { hmacSha256 } from "../utils/hmac.js";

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

// RFC 4231 test cases 1, 2, 3 and 6.
test("custom HMAC-SHA-256 matches RFC 4231", () => {
    const vectors = [
        [
            Buffer.alloc(20, 0x0b),
            Buffer.from("Hi There"),
            "b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7"
        ],
        [
            Buffer.from("Jefe"),
            Buffer.from("what do ya want for nothing?"),
            "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843"
        ],
        [
            Buffer.alloc(20, 0xaa),
            Buffer.alloc(50, 0xdd),
            "773ea91e36800e46854db8ebd09181a72959098b3ef8c122d9635514ced565fe"
        ],
        [
            Buffer.alloc(131, 0xaa),
            Buffer.from("Test Using Larger Than Block-Size Key - Hash Key First"),
            "60e431591ee0b67f0d8a26aacbf5b77f8e0bc6213728c5140546040f0ee37f54"
        ]
    ];

    for (const [key, message, expected] of vectors) {
        assert.equal(hmacSha256(key, message).toString("hex"), expected);
    }
});
