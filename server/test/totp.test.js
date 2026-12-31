import test from "node:test";
import assert from "node:assert/strict";
import {
    createTotpUri,
    decodeBase32,
    encodeBase32,
    generateTotp,
    generateTotpSecret,
    verifyTotp
} from "../services/totp.js";

test("Base32 encoding round-trips a random TOTP secret", () => {
    const secret = generateTotpSecret();
    const decoded = decodeBase32(secret);

    assert.equal(decoded.length, 20);
    assert.equal(encodeBase32(decoded), secret);
});

test("TOTP matches the RFC 6238 SHA-1 test vector", () => {
    const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

    assert.equal(
        generateTotp(secret, { time: 59_000, digits: 8 }),
        "94287082"
    );
});

test("verification accepts the configured clock window and rejects invalid codes", () => {
    const secret = generateTotpSecret();
    const currentTime = 1_700_000_000_000;
    const currentStep = Math.floor(currentTime / 30_000);
    const previousStepCode = generateTotp(secret, {
        time: (currentStep - 1) * 30_000
    });

    assert.equal(
        verifyTotp(secret, previousStepCode, { time: currentTime }),
        currentStep - 1
    );
    assert.equal(
        verifyTotp(secret, "00000", { time: currentTime }),
        null
    );
});

test("authenticator URI identifies the issuer and account", () => {
    const uri = createTotpUri("ABC234", "person@example.com");

    assert.match(uri, /^otpauth:\/\/totp\/NEER:person%40example\.com\?/);
    assert.match(uri, /secret=ABC234/);
    assert.match(uri, /issuer=NEER/);
});
