# User profile encryption

The `User` model stores `username`, `email`, and `flatNumber` as custom
RSA-OAEP ciphertext. The RSA key generation and modular exponentiation are
implemented in `utils/rsa.js`; OAEP uses the project SHA-256 implementation in
`utils/sha256.js`. OS-provided random bytes are used for RSA key generation and
OAEP seeds.

The user-data RSA keyring is wrapped with the existing custom textbook-RSA
keyring wrapper using `RSA_KEYRING_ROOT_KEYS`. No AES, HMAC, or other symmetric
encryption is used for user profile data. Since encrypted fields use randomized
RSA-OAEP, exact-match lookups scan and decrypt user records rather than using
deterministic lookup indexes. Passwords remain bcrypt hashes; password hashing
is separate from profile encryption.

This custom cryptography is for coursework only and is not suitable for real
sensitive data. RSA-OAEP with a 3072-bit key limits each directly encrypted
field to 318 UTF-8 bytes.

## Househelp posting encryption

Househelp posting details are encrypted at rest with the versioned feature RSA
keyring, then decrypted by the server for authenticated clients. This is not
end-to-end encryption; the server can read the details. After backing up
MongoDB and configuring the feature keyring, stop the server and run
`npm run rsa:migrate` from `server` to encrypt existing plaintext househelp
postings and guest registrations. This command also migrates legacy plaintext
data in other supported features.

Guest registration details (resident and guest names, flat number, phone
number, and visit date) are encrypted at rest with the same feature RSA
keyring. Passcodes remain bcrypt hashes. Staff validation decrypts candidate
records on the server to match the submitted resident, flat, phone, and
passcode; guest details are decrypted for the validation and check-in responses.

Lost-and-found post details are also stored as a feature RSA bundle. The
encrypted fields are the item type, item name, category, date, location,
description, and optional image. Post status, poster reference, resolution
date, and timestamps remain separate metadata. Reading or searching a post
decrypts the RSA bundle on the server.

## Reusable digest and MAC utilities

`utils/sha256.js` already exports the project's SHA-256 digest as `sha256`.
Passwords use bcrypt in `utils/hashPassword.js`; they do not use SHA-256.
`utils/sha1.js` exports `sha1`, and `utils/hmac.js` exports `hmac(algorithm,
key, message)`. Both digest functions return a `Buffer`. HMAC uses Node's
standard crypto implementation and supports algorithms such as `"sha1"` and
`"sha256"`. Use SHA-256 for new message-integrity checks; choose SHA-1 only
when required for compatibility with a protocol such as TOTP.

## Community chat encryption

Chat message bodies are encrypted at rest with the feature RSA keyring.
Sender usernames are stored using the same custom RSA-OAEP format as the
encrypted user profile fields. HMAC-SHA256 authenticates the ciphertext,
encrypted username, and other sender metadata. The server verifies the HMAC
before decrypting messages for chat clients. This is not end-to-end encryption:
the server can decrypt and read messages. The project RSA implementation is
academic-only and is not suitable for real sensitive messages.

Configure `CHAT_HMAC_KEY` as a stable, base64-encoded 32-byte random secret.
Generate a value with:

```sh
node --input-type=module -e "import { randomBytes } from 'node:crypto'; console.log(randomBytes(32).toString('base64'))"
```

Keep this secret outside source control and use the same value for every server
instance. If it is lost or changed, stored chat messages will fail integrity
verification. Before starting the updated server with existing chat history,
back up MongoDB, ensure the feature RSA keyring and `CHAT_HMAC_KEY` are
configured, stop the server, and run `npm run chat:encrypt-existing -- --confirm`
from `server`. This migration encrypts legacy message bodies and sender
usernames, updates existing message HMACs, and removes legacy plaintext fields.

## Fresh setup

The old profile scheme used Node crypto and an AES-wrapped keyring. It is not
compatible with this custom implementation. The fresh-data reset below deletes
all user accounts and the old user-data keyring; it does not change the
separate feature RSA keyring. Other feature collections are left untouched and
may retain references to deleted user IDs.

1. Stop the server and back up MongoDB if you may need the old accounts.
2. Ensure `RSA_KEYRING_ROOT_KEYS` is configured and the feature RSA keyring
   already exists in MongoDB.
3. From `server`, run `npm run user-data:reset -- --confirm`. This deletes all
   user accounts, removes the old user-data keyring, and drops its old lookup
   indexes.
4. Run `npm run user-data:setup` to generate and RSA-wrap a new custom
   user-data keyring.
5. Start the server. New registrations use custom RSA-OAEP encryption.

`USER_DATA_KEY_ENCRYPTION_KEY` is no longer used and can be removed from the
server environment after the reset. Keep `RSA_KEYRING_ROOT_KEYS` outside source
control because it contains private RSA key material.
