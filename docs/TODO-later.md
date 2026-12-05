# TODO — deferred improvements

Items here are real improvements but were deliberately not implemented to stay within
the fix-only scope. Add them to a future sprint, not to the current PR.

## Security

- **httpOnly cookies for JWT** (P1-6): The auth token is currently in `localStorage`,
  readable by any XSS. Migrate to httpOnly `SameSite=Strict` cookies for stronger
  protection. Requires CSRF token handling.

- **Phone number change requires OTP re-verification** (P1-2): `updateProfile` currently
  does not allow changing `phone`. Proper flow: send OTP to the new number, verify it,
  then update. Needs a two-step API endpoint.

- **Real ABDM OTP verification for ABHA linking** (P1-4): The current `/abha/link`
  endpoint simulates verification. A real integration requires the user to prove
  ownership of the ABHA number via OTP to the ABHA-linked mobile.

## Infrastructure

- **Cloud storage for file attachments** (P0-7): Render's free tier uses ephemeral disk —
  uploaded files disappear on redeploy. Use S3-compatible storage (AWS S3, Cloudflare R2,
  Backblaze B2) and store object keys in MongoDB.

- **Redis for OTP / rate-limit store** (P0-4): The current in-memory OTP map is lost on
  restart and doesn't work across multiple instances. Use Redis for production resilience.

- **npm audit remediation for major-version jumps**: Some `npm audit` advisories can only
  be resolved by upgrading to a new major version (e.g. Express 5, Mongoose 8). Evaluate
  the breaking changes before upgrading.

## Features

- **Email notifications / SMTP**: The `.env.example` previously listed SMTP vars but no
  mailer exists in the code. Add nodemailer if email confirmation or notifications are
  needed.

- **Doctor-role appointment management**: Currently any user can book against any doctorId.
  A proper doctor portal (availability calendar, slot management) is needed before
  exposing this to real users.

- **DPDP Act 2023 compliance**: This is a student prototype. A real production launch
  targeting Indian users would require a privacy policy, data principal rights endpoints
  (access, correction, erasure, nomination), and a Data Protection Officer designation.
