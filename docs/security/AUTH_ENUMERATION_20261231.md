# Auth enumeration and timing — 2026-12-31

Draft-only record of the account-enumeration and timing close on auth
routes. Not a production CLEAR. No live mail provider, no deploy.

## What changed

| Surface                                      | Before                                                                                                                                                                            | After                                                                                                                                                                                                                                                                                                                                                                                                            |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/auth/register`                    | Existing email: 409 `User already exists` (and a unique-constraint race could surface as 500 `INTERNAL_ERROR`). New email: 201 with a user object. Duplicate path skipped bcrypt. | New and existing emails: **202** `{"ok":true,"message":"Check your email to continue."}`. Unique-constraint races use the same body. Always one bcrypt **hash** at cost 12. Existing / race: queue an "account already exists, sign in or reset your password" notice on the current mail adapter (no-op / in-process logger). Real validation stays **400** `"Invalid input"`. Real server errors stay **500**. |
| Credentials sign-in (`authorizeCredentials`) | Unknown user / missing password returned `null` **before** bcrypt compare.                                                                                                        | Always one bcrypt **compare** at cost 12. Unknown or password-less users compare against `DUMMY_PASSWORD_HASH`, then fail closed.                                                                                                                                                                                                                                                                                |
| `POST /api/auth/forgot-password`             | Same JSON for known vs unknown, but token insert + mail ran only for known users.                                                                                                 | Same JSON. Mail enqueue is deferred (does not block the response). HTTP handler applies a minimum response floor in non-test runtimes.                                                                                                                                                                                                                                                                           |
| `POST /api/auth/resend-verification`         | Same as forgot-password.                                                                                                                                                          | Same treatment as forgot-password.                                                                                                                                                                                                                                                                                                                                                                               |
| Signup UI                                    | Auto sign-in after 201; 409 showed as an error.                                                                                                                                   | Any successful register (202) shows **"Check your email to continue."** for both new and existing emails. No auto sign-in.                                                                                                                                                                                                                                                                                       |

## Rate limiting (present)

- Edge/API limiter (`lib/security/rate-limit.ts`): register / NextAuth sign-in are **auth write** (10 / 60s / client). Other `/api/auth/*` (including forgot-password and resend-verification) are **auth read** (60 / 60s / client).
- Token issuance (`account-lifecycle`): 3 / email / 15 min and 10 / IP / 15 min, consumed **before** the user lookup so known and unknown emails share the 429 body.

## Remaining limitations

- The 250ms response floor is **skipped in unit tests** (`NODE_ENV=test` / `VITEST`). Production still pads. It is a floor, not a constant-time primitive.
- Forgot-password / resend-verification still **await token invalidation + insert** for known users. Deferred mail and the response floor hide the obvious gap; a high-resolution local timer could still see extra DB work.
- Register still **creates a row** for new emails and **does not** for existing ones. bcrypt hash is the expensive equalizer; leftover ORM work is smaller.
- `DUMMY_PASSWORD_HASH` is a public constant (by design). Compare always fails closed when no stored hash exists, even if the dummy secret were guessed.
- The mail adapter is still a **no-op**. Existing-account and verification notices are queued in-process only. Wiring a provider is a separate, authorized change. This change does not add a paid SDK, API key, or live send.
- Sign-in has **no per-email lockout** beyond the IP/UA write limiter. Credential stuffing remains a residual risk.
- NextAuth still maps failed authorize to a generic credentials error. This change does not add a distinct HTTP body for unknown vs wrong password at the NextAuth route; both fail closed after a compare.
- Email normalization (trim + lower) is applied on register and credentials. Callers that previously stored mixed-case addresses may not match until a data cleanup (out of scope).

## Tests

- Register: identical 202 body for new vs existing; `hash` spy on both paths; 400 / 500 coverage kept and adjusted.
- Credentials: `compare` spy on unknown and known-wrong; both return `null`.
- Forgot-password / resend-verification: identical status and body (existing route tests).
- Signup UI: 202 shows the check-email state and does not call `signIn`.
