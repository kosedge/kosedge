# ACCOUNT_UNAVAILABLE alert proposal

**Date:** 2026-12-31  
**Status:** DRAFT proposal — **NOT LIVE**. No alert is created in Sentry, Vercel, or anywhere else by this document.  
**Log event (existing, unchanged):** pino `logger.error` from `logAccountDatabaseOutage` in `apps/web/lib/auth/account-unavailable.ts`  
**Packet:** hardening only. No production action, no merge, no Railway, no live Stripe, no real DB, no sends.

`NFL_EDGE_BOARD_PUBLIC_ENABLED` and `CFB_EDGE_BOARD_PUBLIC_ENABLED` stay **false**. Coming Soon stays **ON**. NFL remains **NO-GO**.

This file names the existing log event and a proposed page. It does not print credential values. Env **names** only if mentioned: `LOG_LEVEL`, `DATABASE_URL`, `NEXT_PUBLIC_SENTRY_DSN`.

---

## 1. Why this is not wired

No live alerting is enabled for Kos Edge www. Paid-launch SLO alerts in [`PAID_LAUNCH_SLO_20261231.md`](./PAID_LAUNCH_SLO_20261231.md) are also **NOT LIVE** (names only). This proposal does **not** create a Sentry alert, a Vercel Observability alert, a Slack webhook, or a pager. Wiring is an **owner** follow-up after an alerting backend is chosen and enabled.

Do not treat this file as a runbook that pages anyone today.

---

## 2. Signal to match

The outage helper already emits a stable event. Do not change it.

| Field        | Value                        | Source                                      |
| ------------ | ---------------------------- | ------------------------------------------- |
| message      | `ACCOUNT_UNAVAILABLE`        | second arg to `logger.error`                |
| `code`       | `ACCOUNT_UNAVAILABLE`        | structured payload                          |
| `class`      | `AccountDatabaseUnavailable` | structured payload                          |
| `surface`    | e.g. `api`                   | caller (`handleApiError` uses `"api"`)      |
| `prismaCode` | `P1001` etc. when present    | Prisma P-code only; never the error message |

**Do not page on** `class: PrismaOrDbError`. That stable code is for Prisma client / driver errors on the non-outage `logError` path (validation, unique constraint, driver `DatabaseError`). Those logs must not include message, stack, emails, or query args. They are not this outage signal.

**Do not match** error `message`, stack, `DATABASE_URL` values, emails, or SQL.

---

## 3. Proposed alert (NOT LIVE)

| Item             | Proposal                                                                                          |
| ---------------- | ------------------------------------------------------------------------------------------------- |
| **Name**         | `account-unavailable`                                                                             |
| **Condition**    | count of pino lines with `code:ACCOUNT_UNAVAILABLE` (or message `ACCOUNT_UNAVAILABLE`) **≥ 3**    |
| **Window**       | rolling **5 minutes**                                                                             |
| **Who**          | email the **owner (Ryan Kos)** only — same paging pick as paid-launch SLO (email owner, no Slack) |
| **Severity**     | S1-adjacent for sign-in / register / entitlement: account DB unreachable                          |
| **Auto-resolve** | count back under 3 in a later 5-minute window                                                     |

Threshold **3 in 5 minutes** matches the named (also NOT LIVE) `paid-launch-db-unreachable` row in the paid-launch SLO packet. Owner may revise to 1/5 min (noisier) or 5/15 min (slower).

Single-event spikes during a deploy or a one-off proxy miss should not page. Sustained fail-closed 503s on auth should.

---

## 4. Where it would be created later

When live alerting exists, create **one** of:

1. **Sentry** alert on the project bound to `NEXT_PUBLIC_SENTRY_DSN`, filter message / tag `ACCOUNT_UNAVAILABLE`, threshold above.
2. **Vercel** Runtime Logs saved query `pino-account-unavailable` (`code:ACCOUNT_UNAVAILABLE` `level:ERROR`) plus an Observability alert on that query.

Do not add a third vendor in this proposal. Do not post to Slack from this file (no webhook URL env name is introduced).

---

## 5. Out of scope / do not do from this doc

- Enable Sentry or Vercel alerts; paste DSN values; create notification channels.
- Merge this draft, mark the PR ready, or push to `deploy-vercel` / `main`.
- Deploy Vercel or Railway; `workflow_dispatch` CLEAR; restore api/worker/beat.
- Flip `NFL_EDGE_BOARD_PUBLIC_ENABLED` or `CFB_EDGE_BOARD_PUBLIC_ENABLED`.
- Change `logAccountDatabaseOutage` payload or copy.
- Hit Stripe, send mail, or open a real database from this file.

---

## 6. Document control

|           |                                                                |
| --------- | -------------------------------------------------------------- |
| File      | `docs/ops/ACCOUNT_UNAVAILABLE_ALERT_20261231.md`               |
| Kind      | DRAFT ops proposal                                             |
| Companion | [`PAID_LAUNCH_SLO_20261231.md`](./PAID_LAUNCH_SLO_20261231.md) |
| Next edit | Owner enables alerting, then a separate PR may wire the rule   |
