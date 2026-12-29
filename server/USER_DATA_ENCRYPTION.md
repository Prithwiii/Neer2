# User profile encryption

The `User` model stores `username`, `email`, and `flatNumber` as RSA-OAEP
encrypted strings. Exact-match lookups use keyed HMAC-SHA-256 indexes; those
indexes reveal whether two records have the same normalized value, but not the
value itself. RSA-OAEP with a 3072-bit key limits each directly encrypted field
to 318 UTF-8 bytes. Passwords remain bcrypt hashes and are never decrypted.

The RSA private key and HMAC key are stored together as an AES-256-GCM
authenticated ciphertext in MongoDB's `user_data_keyrings` collection. The
32-byte key that encrypts that keyring must be kept outside MongoDB and outside
source control, in `USER_DATA_KEY_ENCRYPTION_KEY` (prefer a secrets manager in
production). Losing that key makes profile data unrecoverable. Do not put it in
MongoDB or commit it.

## Initial setup and migration

1. Back up MongoDB.
2. Generate a wrapping key with `npm run user-data:generate-master-key` and
   configure the printed base64 value as `USER_DATA_KEY_ENCRYPTION_KEY` in the
   runtime environment. Keep a secure backup of that secret.
3. Run `npm run user-data:setup` to create the RSA keypair and HMAC key and
   store their encrypted keyring in MongoDB.
4. Run `npm run user-data:migrate` once to encrypt existing user records and
   create the HMAC lookup indexes. This command modifies user documents.
5. Start the server only after the migration succeeds. Startup checks that
   every existing account is encrypted and refuses to serve requests if it
   detects plaintext records or cannot decrypt the keyring.

The fields currently encrypted by registration are the profile identifiers
present in the `User` schema. There is no user phone/contact field in this
schema yet; if one is added, it should be included in the encryption and
lookup-index handling before it is accepted by registration.
