# Required two-factor authentication

All app sessions require an active account and verified TOTP. Registration,
staff activation, and the seeded administrator do not receive a full session
until authenticator enrollment is complete.

## Existing deployments

Back up MongoDB and stop the server before migrating existing accounts. From
the `server` directory, with the existing user-data RSA keyring configured, run:

```powershell
npm run auth:migrate-2fa
```

The migration marks accounts with an enabled, stored TOTP secret as active and
all other accounts as `pending_2fa`. The migration is intentionally explicit;
it is not run automatically at server startup.

Fresh deployments should seed the administrator with `ADMIN_PASS_NEER` set.
The administrator signs in with that password and enrolls an authenticator
before accessing the app; no password reset is required.

## New resident and staff accounts

Residents enter their profile and password, then scan the QR code and verify
an authenticator code before they receive an app session.

An administrator creates staff accounts from **Account Management**. The
activation code is shown once and expires after 24 hours; pass it to the staff
member out of band. Staff activate at `/activate`, choose a password, and then
enroll an authenticator before accessing the app. No email service is used.

After enrollment, each user receives ten single-use recovery codes. Only
hashes are stored. The codes are shown once and should be saved securely.

## Forgotten password

Residents and committee members can choose **Forgot password?** on the login
page and submit their username, flat number, and email. The server creates a
request only when all three match an eligible account; the public response
does not disclose whether the details matched. An administrator reviews
requests at **Password Reset Requests**, verifies the requester out of band,
then approves or rejects the request.

Approval creates a single-use reset code that is shown once to the admin and
expires after 24 hours. The admin hands it to the user out of band. The user
redeems it with a new password. Reset codes are stored as hashes, existing
sessions are invalidated, and the authenticator remains enabled, so the user
must still complete TOTP (or use a recovery code) at next login.

## Lost authenticator

After verifying the staff member's identity out of band, an administrator can
select **Reset 2FA** in Account Management. This invalidates active sessions,
clears the old authenticator and recovery codes, and displays a one-time setup
code for handoff. The staff member signs in with their password, enters that
code, and enrolls a new authenticator.

## Access enforcement

The server creates full sessions only after successful TOTP or recovery-code
verification. Protected requests also check the account's active 2FA status
and session token version. A recovery code is consumed atomically and cannot be
used again.
