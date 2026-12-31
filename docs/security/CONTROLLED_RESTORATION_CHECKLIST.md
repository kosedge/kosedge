# Controlled restoration checklist (C10 + Gate B)

**This is a gate sequence. Each step needs its own authorization.**
This draft does **not** restore, merge, deploy, or CLEAR Railway.

Standing lock until Ryan writes restore authorization naming **service,
git sha, time window, and rollback owner**:

- Railway: model-service / api / worker / beat remain offline
- Draft PR #717 stays draft
- Coming Soon ON (`NFL_EDGE_BOARD_PUBLIC_ENABLED = false`,
  `CFB_EDGE_BOARD_PUBLIC_ENABLED = false`)
- NFL NO-GO · CERT = 0
- No spending, no paid Odds, no sealed-season reads

## 1. Database preservation (separate workstream)

- [ ] Billing / limits check (Hobby invoice questions resolved)
- [ ] Fresh Postgres backup + Redis copy **before** Jan 11, 2027 1:00 PM ET
      backup expiry
- [ ] Off-Railway `pg_dump` verified; Redis inventory only
- [ ] App services stay off

## 2. C10 default-deny service guard

- [ ] This draft’s implementation independently reviewed (IMV or designated
      reviewer)
- [ ] Isolated pytest evidence filed (synthetic secrets only)
- [ ] G3 out-of-repo callers recorded (names only)
- [ ] G5 `INTERNAL_API_SECRET` presence confirmed names-only (CLEAR-gated RO)
- [ ] Closure record filed
- [ ] **Separate** merge decision to `deploy-vercel` (not this draft)

## 3. Gate B (no waiver on this track)

- [ ] `/today` fail-closed + constant-time compare
- [ ] Assemble entitled + private (no public CDN KEI)
- [ ] KEI JSON / pack not imported by client components
- [ ] Preview / cron secrets fail-closed; `OPEN_ACCESS_PREVIEW` exact `"true"`
      only (PR #676)
- [ ] Coming Soon flags remain false
- [ ] Log redaction (PR #677) still in place
- [ ] Independent review of Gate B

## 4. Deploy isolation re-check

- [ ] `.github/workflows/deploy-railway.yml` still `workflow_dispatch` +
      `confirm_c10_clear=CLEAR` + `confirm_services=api,worker,beat`
- [ ] `deploy.yml` model-service hook status recorded (main/`v*` only)
- [ ] Merge of this guard must **not** `railway up` api/worker/beat

## 5. Security posture

- [ ] Credential rotation decision at pre-launch review (see
      `CREDENTIAL_ROTATION_CHECKLIST.md`) — deferred, not done here
- [ ] Postgres public TCP proxy status recorded
- [ ] ADD116: no restore of an artifact built with an exposed credential

## 6. Beat / worker Odds API

- [ ] Impact assessment delivered and accepted
- [ ] Paid pulls paused by default on any worker/beat restart

## 7. IMV sign-off

- [ ] IMV (or designated independent reviewer) signs off on the guard
      **and** the restore record
- [ ] This draft alone is **not** IMV closure

## 8. Ryan written restore authorization

Must name:

- [ ] Service(s)
- [ ] Git SHA
- [ ] Time window
- [ ] Rollback owner

Any `deploy-railway.yml` dispatch with `CLEAR` is itself a Ryan decision.

## 9. Staged restore (only after 1–8)

- [ ] Pinned clean build from the authorized SHA
- [ ] Internal only; Coming Soon ON; NFL NO-GO
- [ ] `/health` content assertions (no sensitive write/spend)
- [ ] No publication; no paid Odds unless separately authorized
