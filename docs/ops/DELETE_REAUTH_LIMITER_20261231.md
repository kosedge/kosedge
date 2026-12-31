# Delete-reauth limiter — 2026-12-31

Operational note only. No product copy, no limiter policy change.

## Scope

Account delete-reauth on `POST /api/account/data-request` (`type=delete`)
counts **every attempt** (counted before the password check) **before bcrypt**.
Existing caps:

- per-user: 5 / 15 minutes (binding limit)
- per-IP: 20 / 15 minutes (secondary bound)

Generic 429 copy is unchanged.

## Default: in-memory, per-instance (unchanged unless opted in)

The default limiter is `createMemoryIssueRateLimiter()` in process memory
(`apps/web/lib/auth/delete-reauth-limit.ts`). Shared counting is **off** unless
`process.env.DELETE_REAUTH_SHARED_LIMITER === "true"` (exact, no trim / case
fold). Unset, empty, `TRUE`, `True`, `" true "` (padded), `yes`, `1`, or any
other value keeps the in-memory path. Only the exact string `true` enables
shared counting.

The in-memory limiter is **not** shared across Vercel/serverless instances.
Each instance has its own counters. Do not treat the IP cap as a fleet-wide
bound while shared mode is off.

## Shared store (opt-in)

When `DELETE_REAUTH_SHARED_LIMITER=true`, counts go through the same Redis
client and `RateLimiterRedis` stack already used by
`apps/web/lib/security/rate-limit.ts` (`getRedisClient`). No new dependency
and no SQL migration.

Shared keys are SHA-256 hashes of user id / IP (`drl:user:…` / `drl:ip:…`).
Raw identifiers are not stored. Redis TTL matches the 15-minute window.
Increments are atomic (`RateLimiterRedis` Lua INCR + EXPIRE). HMAC-keyed
hashes are accepted hardening for later; not this change (no new secret
today). Keys are internal and expire after 15 minutes.

`RateLimiterRedis` is constructed like `lib/security/rate-limit.ts` (no
`rejectIfRedisNotReady`) so a `lazyConnect` client in `wait` can connect on
the first command. If shared mode is on and the store is missing, errors, or
does not answer within 250ms, the attempt is **denied** with the existing 429 /
`RATE_LIMIT_EXCEEDED` / generic copy (fail closed). Enabling the flag without
Redis is intentional fail-closed, not a silent fallback to per-instance memory.

Do not call live Redis from tests; inject `setDeleteReauthSharedStoreForTests`.

## IP key

The IP string passed into `takeDeleteReauthAttempt` comes from
`readTrustedClientIp` (`apps/web/lib/auth/request-ip.ts`). Order is unchanged:

1. `x-real-ip` (preferred; Vercel overwrites this with the connecting client)
2. `x-vercel-forwarded-for`
3. left-most `x-forwarded-for` (last resort; spoofable if the platform does
   not overwrite it)

The binding operator limit remains **per-user 5 / 15m**.

**PR:** draft against `cursor/rc-integration-20261231`. No merge to
`deploy-vercel` or `main`.
