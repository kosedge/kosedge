# Auth enumeration and timing — 2026-12-31

Draft-only record of the account-enumeration and timing close on auth
routes. Not a production CLEAR. No live mail provider, no deploy.

## What changed

| Surface                                      | Before                                                                            | After                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| -------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POST /api/auth/register`                    | Existing email distinguishable; duplicate path skipped bcrypt.                    | New and existing emails: **202** `{"ok":true,"message":"Thanks. Continue to sign in with your email and password."}`. Always one bcrypt **hash** at cost 12. Duplicate lookup is case-insensitive. Existing / race: enqueue an "account already exists" notice on the no-op adapter. Verification issuance is deferred with `after()`. Real validation stays **400** `"Invalid input"`. Real server errors stay **500**. All three statuses share the register response floor. |
| Credentials sign-in (`authorizeCredentials`) | Unknown user / missing password returned `null` **before** bcrypt compare.        | Always one bcrypt **compare** at cost 12. Unknown or password-less users compare against `DUMMY_PASSWORD_HASH`, then fail closed. Lookup is case-insensitive so legacy mixed-case rows still match.                                                                                                                                                                                                                                                                            |
| `POST /api/auth/forgot-password`             | Same JSON for known vs unknown, but token insert + mail ran only for known users. | Same JSON. Mail enqueue is deferred. HTTP floor in non-test runtimes, including 400/500.                                                                                                                                                                                                                                                                                                                                                                                       |
| `POST /api/auth/resend-verification`         | Same as forgot-password.                                                          | Same treatment as forgot-password.                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Signup UI                                    | Pointed users at an inbox.                                                        | Identical copy for new and existing: **"Thanks. Continue to sign in with your email and password."** Sign in link kept. No auto sign-in. No inbox claim (mail is a no-op).                                                                                                                                                                                                                                                                                                     |
| Rate-limit key                               | IP + User-Agent.                                                                  | Platform-trusted client IP only (`x-real-ip`, then `x-vercel-forwarded-for`, then `cf-connecting-ip`, then left-most `x-forwarded-for`). UA dropped.                                                                                                                                                                                                                                                                                                                           |
| No-op mailer                                 | Unbounded `delivered` array.                                                      | Ring cap 50. Addresses stored only in test.                                                                                                                                                                                                                                                                                                                                                                                                                                    |

## Rate limiting (present)

- Edge/API limiter (`lib/security/rate-limit.ts`): register / NextAuth sign-in are **auth write** (10 / 60s / client IP). Other `/api/auth/*` are **auth read** (60 / 60s / client IP).
- Token issuance (`account-lifecycle`): 3 / email / 15 min and 10 / IP / 15 min, consumed **before** the user lookup so known and unknown emails share the 429 body.

## Remaining limitations

- Response floors are **skipped in unit tests** (`NODE_ENV=test` / `VITEST`). Production still pads. A floor is not a constant-time primitive.
- Forgot-password / resend-verification still **await token invalidation + insert** for known users. Deferred mail and the response floor hide the obvious gap; a high-resolution local timer could still see extra DB work.
- Register still **creates a row** for new emails and **does not** for existing ones. The duplicate path does a second `findFirst` by id; leftover ORM work is smaller than bcrypt. The register floor is set above the measured new-email bcrypt+create stand-in.
- `DUMMY_PASSWORD_HASH` is a public constant (by design). Compare always fails closed when no stored hash exists, even if the dummy secret were guessed.
- The mail adapter is still a **no-op**. Existing-account and verification notices are queued in-process only. `after()` ties deferred work to the request on Vercel; tests use a flush helper. Wiring a provider is a separate, authorized change.
- Sign-in has **no per-email lockout** beyond the IP write limiter. Credential stuffing remains a residual risk.
- NextAuth still maps failed authorize to a generic credentials error. This change does not add a distinct HTTP body for unknown vs wrong password at the NextAuth route; both fail closed after a compare.
- Email lookup is case-insensitive at read time. Stored mixed-case rows can still exist; there is no data migration.

## Tests

- Register: identical 202 body for new vs existing; `hash` spy on both paths; mixed-case duplicate; 400 / 500 coverage kept.
- Credentials: `compare` spy on unknown and known-wrong; mixed-case insensitive lookup.
- Forgot-password / resend-verification: identical status and body (existing route tests).
- Signup UI: 202 shows the continue-to-sign-in copy and does not call `signIn`.
- Timing measurement: p50/p95/max for new vs existing bcrypt paths; floor must be ≥ new-email max.
