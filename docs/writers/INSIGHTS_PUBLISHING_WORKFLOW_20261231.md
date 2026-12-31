# Insights publishing workflow — 2026-12-31

**Owner:** Riley Nash (fact gate) stamps the registry. Ryan approves publishing any paid article.  
**Status:** Workflow only. This PR does **not** publish new articles.  
**Timezone:** America/New_York  
**Code:** `apps/web/lib/insights/publishing/`

An Insights article reaches readers only when **all** of the following hold:

1. It exists in the catalog (`doctrine.ts` or `desk-notes.ts`).
2. It has a publish record in `INSIGHT_PUBLISH_REGISTRY`.
3. The record state is `published`, or `scheduled` with `now >= publishAt`, or `expired` / past `expiresAt` (archived, not current).
4. Either **LEGACY_GRANDFATHERED** with a matching frozen catalog hash (unedited existing catalog only) **or** a Riley Nash **CLEAR** attestation.
5. A **CLEAR** is issued only by **Riley Nash**. Riley files the full gate note **internally**. The public repo commits only a minimal attestation JSON (`content/insights/clearances/<slug>.json`) binding `sourceMdSha256`, `catalogSha256`, `gateNoteSha256`, and `gateNotePath` (internal reference string — the evaluator does not read the gate-note file). Verdict must be `CLEAR` and editor must be `Riley Nash`. Catalog-field edits (including `tier` / `isPro`, title, body, expiry, publish dates) invalidate CLEAR. Editing the source `.md` invalidates CLEAR.

**Attestation control:** Only Riley Nash creates each attestation JSON. Riley supplies the values. Chief of Staff verifies that JSON against Riley's internal gate note (path plus sha256) before any merge. Committing an attestation not supplied by Riley is a process violation. The hashes are a desk check, not cryptographic proof that the gate note is authentic.

Unknown or missing state, missing record, missing CLEAR (on non-legacy), RETURN / kickback, wrong editor, missing attestation, fixture used outside tests, or hash mismatch → **fail closed**. Draft and fact-gate-cleared never reach readers.

---

## Inventory (reuse, do not rebuild)

| Part                                                                                  | Class                                                        | Notes                                                              |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------ |
| `/insights`, doctrine, notes, sports routes + cards                                   | **EXISTING AND VERIFIED**                                    | Production 200s; `content.test.ts`, `upgrade-cta-boundary.test.ts` |
| `InsightArticle` + free/Pro `tier` + `getEntitledProAccessState()`                    | **EXISTING AND VERIFIED**                                    | UI lock reused; now also strips Pro bodies server-side             |
| Sitemap Insights URLs                                                                 | **EXISTING AND VERIFIED** (behavior change documented below) | `lib/seo.ts` now lists only **current free** readable articles     |
| `docs/writers/EDITOR_FACT_GATE.md`                                                    | **EXISTING AND VERIFIED**                                    | Product law. This workflow is the Insights publish hook            |
| Launch packets `content/writers/launch-2027/` + `LAUNCH_CONTENT_CALENDAR_20270102.md` | **EXISTING BUT UNVERIFIED**                                  | Riley **SIT**. Not in the Insights catalog. Do not publish         |
| Publish states + source-md CLEAR + expiry                                             | **MISSING → added here**                                     | Engine + registry. No new articles                                 |
| MDX `apps/web/content/insights/*.mdx` + `lib/mdx.ts`                                  | **SUPERSEDED**                                               | Not wired to `/insights` routes                                    |
| Numbered pillars `lib/insights/pillars/`                                              | **SUPERSEDED**                                               | Deprecated; public UI uses doctrine + desk notes                   |

---

## States

| State                                        | Readers                                                                                     |
| -------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `draft`                                      | Hidden                                                                                      |
| `fact_gate_cleared`                          | Hidden (CLEAR recorded; not scheduled)                                                      |
| `scheduled`                                  | Hidden until `publishAt`; then treated as published                                         |
| `published`                                  | Current, if clearance holds and not past `expiresAt` / `reviewBy`                           |
| `expired` (or past `expiresAt` / `reviewBy`) | Archived — URL may still resolve with an archive banner; not current; not in sitemap/search |
| `withdrawn`                                  | Hidden                                                                                      |
| missing / unknown                            | Hidden                                                                                      |

Manual archive (`state: "expired"` with no review-by) is archived, not “needs review.” “Needs review” applies only when a review-by / expiry instant actually passed.

---

## How an editor loads a cleared article

Do **not** copy `content/writers/launch-2027/` into Insights. Do **not** add a new catalog row unless CoS opens a later publish PR. **Ryan approves publishing any paid (`tier: "pro"`) article.**

**Who stamps the registry:** Riley Nash. Writers and CoS do not self-CLEAR. Any editor name other than `Riley Nash` is rejected.

**Attestation vs full gate note:** Riley files the full gate note internally (not in this public repo). The committed artifact is the attestation JSON that Riley supplied. `gateNotePath` is an internal reference string only. CoS checks that path plus `gateNoteSha256` against Riley's internal note before merge. Do not invent or restamp an attestation.

**How a filed `.md` maps to the catalog:**

1. Writer files the article as markdown under `content/writers/` (or the desk’s current filing tree).
2. CoS maps that file into `doctrine.ts` or `desk-notes.ts` with a stable `slug`. The TypeScript catalog is the renderable form; the `.md` is the filed source of truth for CLEAR.
3. The publish record’s `sourceMdPath` points at that `.md`. `attestationPath` points at `content/insights/clearances/<slug>.json`.

For copy that already lives in `apps/web/lib/insights/content/` (the existing catalog) and has **not** been edited: do **not** issue a CLEAR. Those rows stay `LEGACY_GRANDFATHERED` bound to a frozen catalog hash.

**If a legacy essay is edited, it loses LEGACY status.** Do not restamp `legacy.contentHash`. Drop `legacy` from the record. File a source `.md`. The article is not shown until Riley issues a full CLEAR via an attestation JSON that Riley supplies. Process Over Outcomes is in that state: source is `content/writers/insights/process-over-outcomes.md`. Do not commit an attestation until Riley sends it.

For **new** copy (and for edited former-legacy copy):

1. **File** the `.md`. Map it into `doctrine.ts` or `desk-notes.ts`.
2. **CoS** sets `publishAt` and `expiresAt` / `reviewBy` on the publish record **before** Riley's CLEAR. Those dates are inside `catalogSha256`. Any later date change hides the article until it is re-gated. Flip `state` to `scheduled` or `published` after Ryan's paid-article approval when `tier` is `pro`. Leave `attestationPath` unset until Riley supplies the JSON. The article cannot reach readers yet.
3. **Riley** runs `docs/writers/EDITOR_FACT_GATE.md` A–F against the filed `.md`. Voice stays untouched. Unverified → KICK BACK. Do not invent. File the full gate note **internally**.
4. **On CLEAR**, Riley hashes the **source `.md` bytes** and the **rendered catalog** (every field that affects rendering or entitlement, including `tier` / `isPro`, title, body, `publishAt`, `expiresAt`, `reviewBy`). Riley hashes the internal gate note. Riley supplies the attestation JSON. CoS verifies it against that internal gate note (path plus sha256) and then commits only:

   `content/insights/clearances/<slug>.json`

   ```json
   {
     "slug": "<slug>",
     "verdict": "CLEAR",
     "editor": "Riley Nash",
     "sourceMdSha256": "<sha256 of the filed source .md bytes>",
     "catalogSha256": "<sha256 of the rendered catalog fields>",
     "gateNoteSha256": "<sha256 of the internal gate note>",
     "gateNotePath": "internal:<desk-reference-only>",
     "clearedAt": "<ISO America/New_York>"
   }
   ```

   Riley stamps `attestationPath` on the already-dated registry row:

   ```ts
   {
     slug: "<slug>",
     kind: "desk-note", // or "doctrine"
     state: "published", // or "scheduled" if publishAt is still in the future
     tier: "free", // paid articles need Ryan approval before publish
     sourceMdPath: "content/writers/<file>.md",
     attestationPath: "content/insights/clearances/<slug>.json",
     publishAt: "<already set before CLEAR>",
     expiresAt: "<already set before CLEAR, or null>",
     reviewBy: "<already set before CLEAR, or null>",
   }
   ```

   Anything other than `verdict: "CLEAR"` (including RETURN) means not shown. Fixture attestations (`fixture: true` or paths under `__tests__/`) are honored only when `NODE_ENV==='test'`. Production rejects them. There is no env-var override.

5. **Refile / changed lines / catalog edits:** if the source `.md` is refiled, or any rendered catalog field changes (including flipping Pro → free, or changing publish / expiry dates), CLEAR no longer matches. Readers see nothing until Riley re-gates and restamps the attestation. Do not reuse an old CLEAR on new bytes or a new catalog hash.

Pro `tier` articles: teasers may list; **bodies never** go in public payloads, search, sitemap, or metadata. Entitlement is `getEntitledProAccessState()` (open-access preview is ignored).

### Deployed file tracing

Insights routes read the source `.md` and attestation JSON at runtime. `apps/web/next.config.ts` `outputFileTracingIncludes` lists those files for `/insights`, `/insights/doctrine`, `/insights/doctrine/[slug]`, `/insights/notes/[slug]`, `/insights/sports`, `/insights/sports/[sport]`, and `/insights/[slug]`:

- `../../content/insights/clearances/**/*`
- `../../content/writers/**/*`

A publishing-engine test asserts those includes. Do not drop them.

---

## Existing live articles (this PR)

Forward-only `LEGACY_GRANDFATHERED` (`legacy-published-20261231`). **Never stored as CLEAR.** Covers only the existing catalog slugs, bound to frozen catalog hashes. **An edited legacy essay loses LEGACY and needs a full Riley CLEAR via an attestation** — do not restamp the frozen hash.

| Set                                                                                                                                                                                    | Reader behavior                                                                                                                                                                     |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3 doctrine essays kept current (Threshold Discipline, Bankroll and Variance, No Forced Action)                                                                                         | Unchanged URLs, full free body, still in sitemap                                                                                                                                    |
| Process Over Outcomes                                                                                                                                                                  | Left LEGACY. Source `.md` filed at `content/writers/insights/process-over-outcomes.md`. Hidden (`missing_clearance`) until Riley supplies the attestation JSON. Not in sitemap.     |
| 6 doctrine essays archived with **no text edits** (Make Our Number First, Model vs KEI vs Market, CLV Is a Diagnostic, Information Has Tiers, Price Matters, From Simulation to Price) | Same URLs still resolve. Shown as **Archived — this note is not current desk copy.** Dropped from sitemap/search. Present-tense product claims writers can revise and re-gate later |
| 5 August desk notes                                                                                                                                                                    | Same URLs still resolve. Archived (review-by passed). Dropped from sitemap/search                                                                                                   |

**Documented changes vs prior production:**

- This Week no longer falls back to stale August notes as “open notes.”
- Pro note bodies are stripped before public render; Pro URLs are noindex and out of the sitemap.
- Archived notes get an archive banner that is true for both expiry and manual archive. Metadata titles, descriptions, and OG previews are prefixed `Archived — `.
- Launch-2027 packets remain unpublished.
- Process Over Outcomes is hidden pending Riley's attestation JSON. The source `.md` is filed; no attestation is in this PR.
- `/pro/clv-tracker` and `/pro/[sport]/tracking` do not render CLV benchmark data. Tracker copy: “CLV Tracker is not currently available.” Tracking copy: “CLV tracking is not currently available.”

Publish nothing new from this workflow until a later CoS publish PR.

---

## Known limitation

Pro article bodies currently live in this public repository (TypeScript catalog). Anyone who can read the GitHub repo can read that copy. Server-side redaction only protects public site payloads, search, sitemap, and metadata. **Git history already exposes existing bodies.** Moving Pro bodies out of the public repo — and rewriting history — are owner decisions. Do not add any new Pro article text in this repo while that limitation stands.

Production **serves** Pro bodies only through `ProBodySource`. The default is `none` (title + teaser; page shows “Pro article coming soon”). Options and attestation-sha carry-over: `docs/INSIGHTS_PRO_BODY_STORAGE_OPTIONS.md`. The CI guard is `scripts/ci/check-insights-pro-bodies.mjs`.
