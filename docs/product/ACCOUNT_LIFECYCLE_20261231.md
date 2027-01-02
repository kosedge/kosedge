# Account database dependency map and lifecycle (draft)

Date: 2026-12-31  
Branch: draft only — do not merge to `deploy-vercel` / `main`, do not apply the migration in production, do not send mail.

This note maps **every production read/write of user accounts**, names the env vars that supply the connection, and records the draft password-reset / email-verification / export-delete path. Values are never read here. Operators must check **names only**.

## Owner decisions (exact choices)

1. **Mail:** `NoOpMailSender` only. No Resend, SendGrid, Postmark, SES, Mailgun, or Nodemailer SDK. No live sends.
2. **Token hashing:** SHA-256 of a 32-byte `base64url` secret. Not bcrypt (tokens are high-entropy). Raw tokens never persist.
3. **TTL:** password reset **1 hour**; email verification **24 hours**. Single use via `usedAt` (atomic `updateMany` where `usedAt IS NULL`).
4. **Issuance rate limit:** 3 per email / 15 minutes and 10 per IP / 15 minutes, in-process. Existing `/api/auth` middleware still applies on top (does not key by email).
5. **Enumeration:** forgot-password and resend-verification always return the same 200 body for known and unknown emails. Invalid/expired/reused consume always returns the same 400 body. Register **keeps 409** (pre-existing; not changed in this draft).
6. **Export/delete:** authenticated stub only. Inserts `AccountDataRequest` with status `RECEIVED`. POST and GET require a same-origin `Origin` or `Referer` against **configured** origins only (canonical site/auth URL; Vercel preview hosts when `VERCEL_ENV` is not production; `http://localhost` in development). Do not trust `Host` / `X-Forwarded-Host`. Origin present but `null`/unparsable does not fall back to Referer. Reject `Sec-Fetch-Site` cross-site / same-site. Delete requires password re-check via `comparePasswordOrDummy` and a dedicated 5/user + 20/IP per 15 minutes limit counted **before** bcrypt. No fulfillment worker, no actual delete, no zip download.
7. **`AUTH_SECRET`:** remains optional in `EnvSchema`. NextAuth still requires the name at runtime in production. This draft does not print or log it.
8. **`DATABASE_URL`:** remains optional in `EnvSchema`. Prisma operations fail closed through a proxy if the name is unset.
9. **Coming Soon / NFL NO-GO:** `NFL_EDGE_BOARD_PUBLIC_ENABLED` and `CFB_EDGE_BOARD_PUBLIC_ENABLED` stay false. Not touched.
10. **Migration:** additive file only. Not applied from this PR.

## Production connection (names only)

| Name                  | Who reads it                                                                                                                             | If missing                                                                                                                                                                                                                                                                                                                                                                                                                                                              | If unreachable / invalid                                                 |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `DATABASE_URL`        | `apps/web/lib/db.ts` (Prisma 7 `PrismaPg` adapter); `apps/web/prisma.config.ts` (CLI); `apps/web/lib/config/env.ts` (optional URL parse) | Runtime Prisma client is a Proxy. First query throws `DATABASE_URL is required at runtime for Prisma operations.` Register and other `withErrorHandler` routes return **500**. NextAuth `authorize` throws → `[...nextauth]` returns **500** JSON `AuthError`. `lib/auth/pro.ts` **catches** and returns `forbidden` (fail closed). `prisma.config.ts` falls back to `postgresql://build:build@localhost:5432/build` **for generate only**, never as a live account DB. | Prisma query throws. Same 500 / `forbidden` paths. No retry in app code. |
| `AUTH_SECRET`         | NextAuth JWT; parsed optional in `env.ts`                                                                                                | Production Auth.js configuration error (sign-in/session fail). Env parse does not throw.                                                                                                                                                                                                                                                                                                                                                                                | Not a DB. Sessions will not verify.                                      |
| `AUTH_URL`            | NextAuth host; reset/verify link origin (`account-lifecycle.ts`)                                                                         | Links in noop mail bodies are path-only (`/auth/reset-password?token=…`). NextAuth may mis-infer host (`trustHost: true` is set).                                                                                                                                                                                                                                                                                                                                       | N/A                                                                      |
| `SITE_URL`            | Fallback origin for lifecycle links                                                                                                      | Same as missing `AUTH_URL`.                                                                                                                                                                                                                                                                                                                                                                                                                                             | N/A                                                                      |
| `REDIS_URL`           | `lib/security/rate-limit.ts` only                                                                                                        | In-memory limiter. Lifecycle issuance limiter is **always** in-process in this draft.                                                                                                                                                                                                                                                                                                                                                                                   | Falls back to memory limiter.                                            |
| `OPEN_ACCESS_PREVIEW` | `lib/auth/pro.ts`                                                                                                                        | Fail-closed (no Pro). Unrelated to account rows.                                                                                                                                                                                                                                                                                                                                                                                                                        | N/A                                                                      |
| `AUTH_TRUST_HOST`     | Documented in `.env.example`                                                                                                             | NextAuth `trustHost: true` is already hardcoded in `lib/auth/config.ts`.                                                                                                                                                                                                                                                                                                                                                                                                | N/A                                                                      |

Do not `echo`, `printenv`, or log these values. Confirm presence with platform UI (Vercel env names) or `test -n` style name checks.

## Production reads and writes of `User` (and related)

JWT sessions: `session.strategy = "jwt"`. The `Session` table is **not written** on sign-in. OAuth `Account` writes are **inactive** (Google/GitHub providers commented out).

### Writes

| Surface                | File                                      | Operation                                                             | When                                               |
| ---------------------- | ----------------------------------------- | --------------------------------------------------------------------- | -------------------------------------------------- |
| Register               | `apps/web/app/api/auth/register/route.ts` | `prisma.user.findUnique({ email })` then `prisma.user.create`         | `POST /api/auth/register`                          |
| Register (draft)       | same + `lib/auth/account-lifecycle.ts`    | `AccountLifecycleToken` insert if user exists after create; noop mail | Best-effort; signup still 201 if this throws       |
| Password reset consume | `app/api/auth/reset-password/route.ts`    | mark token used; `prisma.user.update` password hash                   | Valid unused unexpired token                       |
| Email verify consume   | `app/api/auth/verify-email/route.ts`      | mark token used; `prisma.user.update` `emailVerified`                 | Valid unused unexpired token                       |
| Token issuance         | `forgot-password` / `resend-verification` | invalidate unused tokens of that purpose; insert hashed token         | Only if a user row exists (response still generic) |
| Data request stub      | `app/api/account/data-request/route.ts`   | `AccountDataRequest` insert `RECEIVED`                                | Authenticated session                              |

### Reads

| Surface                          | File                                                                 | Operation                                                                                                | Missing/unreachable DB                                               |
| -------------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| NextAuth credentials `authorize` | `lib/auth/config.ts`                                                 | `prisma.user.findUnique({ email })` + bcrypt compare                                                     | Throw → route 500 JSON                                               |
| Entitlement                      | `lib/auth/pro.ts` `getEntitledProAccessState`                        | `auth()` then `prisma.user.findUnique({ id })` selecting `role`, `subscriptionStatus`, `subscriptionEnd` | `catch` → `forbidden`                                                |
| Role helpers                     | `lib/auth/pro.ts` `hasRole` / `getUserRole`                          | `findUnique` `role`                                                                                      | `false` / `null`                                                     |
| Pro layout                       | `app/(pro)/pro/layout.tsx`                                           | `getProAccessState()`                                                                                    | Unauthenticated → `/auth/signin`; else `/pricing`                    |
| Insights                         | `app/(docs)/insights/**`                                             | `isEntitledProUser()` (ignores open-access preview)                                                      | Treat as not entitled                                                |
| Pricing                          | `app/pricing/page.tsx`                                               | `isProUser()`                                                                                            | Preview flag or DB; **file owned by parallel job — not edited here** |
| Fair-lines / edges-desk APIs     | `app/api/{nfl,cfb,nba,…}/fair-lines`, `nfl/edges-desk`, `line-curve` | `getProAccessState()`                                                                                    | 401 Unauthorized                                                     |
| Gate B                           | `lib/auth/internal-secret.ts`                                        | Pro session **or** `INTERNAL_API_SECRET`                                                                 | Unset secret + no Pro → 503. **Not edited here.**                    |
| New lifecycle lookups            | `lib/auth/account-lifecycle-store.ts`                                | `user.findUnique` by email/id; token by `tokenHash`                                                      | 500 via `withErrorHandler`                                           |

Edge middleware (`lib/auth/config.edge.ts`, `lib/auth/edge.ts`) does **not** touch Prisma.

## Schema drift operators must confirm (names only)

`schema.prisma` already defines `User`, `Account`, `Session`, `VerificationToken`. The checked-in init migration `20260129194513_init` **does not create those tables**. Additive migration `20261231180000_account_lifecycle` FKs to `"User"("id")`.

Before apply (not in this PR):

1. Vercel project `kosedge` Production has env **name** `DATABASE_URL` (no value inspection).
2. Vercel Production has env **name** `AUTH_SECRET`.
3. Confirm `User` table exists in that database (information_schema / Prisma Studio). If it does not, create the Auth.js tables first; this migration will fail on the FK.
4. Confirm additive SQL only `CREATE TYPE` / `CREATE TABLE` / indexes / FKs — no `DROP`, no `ALTER` of existing columns.
5. Do not run `prisma migrate deploy` against production from this draft.

## Draft API

| Method   | Path                            | Auth                  | Behavior                                                                                     |
| -------- | ------------------------------- | --------------------- | -------------------------------------------------------------------------------------------- |
| POST     | `/api/auth/forgot-password`     | no                    | Generic 200; hashed token + noop mail only if user exists                                    |
| POST     | `/api/auth/reset-password`      | no (token)            | Generic 400 if invalid/expired/reused; updates password hash                                 |
| POST     | `/api/auth/resend-verification` | no                    | Generic 200                                                                                  |
| GET/POST | `/api/auth/verify-email`        | no (token)            | Sets `emailVerified`; generic 400 otherwise                                                  |
| POST     | `/api/account/data-request`     | session + same-origin | `{ type: "export" \| "delete" }` → 201 `received` stub. Delete also sends `confirmPassword`. |
| GET      | `/api/account/data-request`     | session + same-origin | Lists the caller’s request rows                                                              |

UI: `/auth/forgot-password`, `/auth/reset-password?token=`, `/auth/verify-email?token=`. Sign-in gained a forgot-password link.

## Export / delete design (not implemented beyond the stub)

1. Signed-in same-origin request submits `export` or `delete`. Delete includes `confirmPassword`.
2. Row stored as `RECEIVED`. This is the legal “we have the request” receipt.
3. **Not in this draft:** cooling-off, worker to dump JSON, Stripe cancellation, session revoke, hard delete, anonymize writeups. Password re-check is required for delete; it does not enable fulfillment.
4. Owner must later choose: async email of export vs in-app download; 30-day delete delay vs immediate; whether Pro entitlement survives a pending delete.
5. Stub never returns other users’ rows.

## Tests

- Token expiry, reuse, and enumeration-safe bodies: `apps/web/__tests__/lib/auth/account-tokens.test.ts`, `account-lifecycle.test.ts`, `apps/web/__tests__/api/auth/account-lifecycle-routes.test.ts`.
- Existing `register.test.ts` and `pro.test.ts` remain the auth regression net.

## Out of scope / not touched

Stripe billing, pricing/legal/trust pages, SEO metadata/sitemap/robots, C10 caller files, `docs/security/C10_GATE_B_CLOSURE_*`, production-smoke, CFB soak CI, Railway, sealed seasons, `data/`.
