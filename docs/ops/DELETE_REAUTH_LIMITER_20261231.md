# Delete-reauth limiter — 2026-12-31

Operational note only. No product copy, no limiter policy change.

## Scope

Account delete-reauth on `POST /api/account/data-request` (`type=delete`)
counts all attempts (counted before the password check) **before bcrypt**. Existing caps:

- per-user: 5 / 15 minutes (binding limit)
- per-IP: 20 / 15 minutes (secondary bound)

Generic 429 copy is unchanged.

## In-memory, per-instance

The limiter is `createMemoryIssueRateLimiter()` in process memory
(`apps/web/lib/auth/delete-reauth-limit.ts`). It is **not** shared across
Vercel/serverless instances. Each instance has its own counters. Do not treat
the IP cap as a fleet-wide bound.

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
