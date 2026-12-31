# Credential rotation checklist (governance only)

**This is a checklist. It is not authorization to rotate anything.**

Do **not** read, print, copy, or rewrite real secrets, Railway variables,
Vercel env, `.env`, `odds-api-keys.ts`, crontab, or key files while
executing this document. Rotation remains **DEFERRED** to the pre-launch
security review (t4033u, t5896u). PR #677 redacts Odds keys in logs; it
does not rotate.

Ryan written authorization is required before any rotation step. ADD116:
never redeploy an artifact built with an exposed credential.

## Before launch (names only)

- [ ] Inventory named credentials (do not open values):
  - [ ] `INTERNAL_API_SECRET` (model-service api + worker + Vercel)
  - [ ] `AUTH_SECRET` / NextAuth
  - [ ] Odds API keys (primary + backup) and widget access key
  - [ ] `CRON_SECRET` (Vercel cron)
  - [ ] Postgres / Redis URLs and passwords
  - [ ] OAuth client secrets (Google / GitHub) if configured
  - [ ] Sentry / other vendor tokens
  - [ ] Any crontab or local plaintext key (F-4; t5896u)
- [ ] Confirm owners and blast radius for each name
- [ ] Confirm Postgres public TCP proxy status (record only)
- [ ] Confirm old model-service deploy hook status (record only)
- [ ] Confirm ADD116 compliance plan (fresh build after any exposure)

## Rotation procedure (do not run from this draft)

Each item needs its own Ryan written CLEAR naming the secret, window,
and rollback owner:

- [ ] Generate new secret out-of-band (password manager / platform UI)
- [ ] Dual-write / overlap window if callers cannot atomically switch
- [ ] Update Vercel + Railway **without** logging the value
- [ ] Confirm fail-closed behavior if a side is missed (503/401, not 200)
- [ ] Retire the old value
- [ ] Record rotation in the ops register (name + timestamp, not the value)

## Explicitly out of scope here

- Reading current values
- Railway variable writes
- Vercel env writes
- Odds key rotation
- Postgres password rotation
- Crontab edits
