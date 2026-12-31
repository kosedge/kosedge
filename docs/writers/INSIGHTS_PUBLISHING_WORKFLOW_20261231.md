# Insights publishing workflow — 2026-12-31

**Owner:** Riley Nash (fact gate) stamps the registry. Ryan approves publishing any paid article.  
**Status:** Workflow only. This PR does **not** publish new articles.  
**Timezone:** America/New_York  
**Code:** `apps/web/lib/insights/publishing/`

An Insights article reaches readers only when **all** of the following hold:

1. It exists in the catalog (`doctrine.ts` or `desk-notes.ts`).
2. It has a publish record in `INSIGHT_PUBLISH_REGISTRY`.
3. The record state is `published`, or `scheduled` with `now >= publishAt`, or `expired` / past `expiresAt` (archived, not current).
4. Either **LEGACY_GRANDFATHERED** (existing catalog only) **or** a Riley Nash **CLEAR**.
5. A **CLEAR** is issued only by **Riley Nash**, with a filed gate note (path + sha256 required). It binds to the sha256 of the **filed source `.md` file bytes**, plus that gate-note path and the gate-note sha256. Catalog-field hashes are not a CLEAR. Any other editor name is rejected. Editing the `.md` invalidates CLEAR.

Unknown or missing state, missing record, missing CLEAR (on non-legacy), kickback, wrong editor, missing sources, or hash mismatch → **fail closed**. Draft and fact-gate-cleared never reach readers.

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

**How a filed `.md` maps to the catalog:**

1. Writer files the article as markdown under `content/writers/` (or the desk’s current filing tree).
2. CoS maps that file into `doctrine.ts` or `desk-notes.ts` with a stable `slug`. The TypeScript catalog is the renderable form; the `.md` is the filed source of truth for CLEAR.
3. The publish record’s `factGate.sources.sourceMdPath` points at that `.md`. `gateNotePath` points at Riley’s filed gate note.

For copy that already lives in `apps/web/lib/insights/content/` (the existing catalog): do **not** issue a CLEAR. Those rows stay `LEGACY_GRANDFATHERED`.

For **new** copy:

1. **File** the `.md`. Map it into `doctrine.ts` or `desk-notes.ts`. Leave it out of the registry (or set `state: "draft"`). It cannot reach readers.
2. **Riley** runs `docs/writers/EDITOR_FACT_GATE.md` A–F against the filed `.md`. Voice stays untouched. Unverified → KICK BACK. Do not invent. File a gate note (path required).
3. **On CLEAR**, hash the **source `.md` bytes** and the **gate-note bytes**. Binding hash = sha256 of `sourceMdSha256 + gateNotePath + gateNoteSha256`. Riley stamps `INSIGHT_PUBLISH_REGISTRY[<slug>]`:

   ```ts
   {
     slug: "<slug>",
     kind: "desk-note", // or "doctrine"
     state: "fact_gate_cleared",
     tier: "free", // paid articles need Ryan approval before publish
     factGate: {
       verdict: "CLEAR",
       editor: "Riley Nash",
       clearedAt: "<ISO America/New_York>",
       contentHash: "<binding sha256 hex>",
       sources: {
         sourceMdPath: "content/writers/<file>.md",
         sourceMdSha256: "<sha256 of those file bytes>",
         gateNotePath: "docs/writers/<riley-gate-note>.md",
         gateNoteSha256: "<sha256 of the gate-note bytes>",
       },
     },
   }
   ```

4. **CoS** sets `publishAt` and flips `state` to `scheduled` or `published` after Ryan’s paid-article approval when `tier` is `pro`. Set `expiresAt` / `reviewBy` on time-sensitive desk notes so they cannot look current after that instant.
5. **Refile / changed lines:** if the source `.md` is refiled, bytes change and CLEAR no longer matches. Readers see nothing until Riley re-gates the **changed lines** and restamps path + hashes. Do not reuse an old CLEAR on new bytes.

Pro `tier` articles: teasers may list; **bodies never** go in public payloads, search, sitemap, or metadata. Entitlement is `getEntitledProAccessState()` (open-access preview is ignored).

---

## Existing live articles (this PR)

Forward-only `LEGACY_GRANDFATHERED` (`legacy-published-20261231`). **Never stored as CLEAR.** Covers only the existing catalog slugs.

| Set                                                                                                                                                                                    | Reader behavior                                                                                                                                                                     |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 4 doctrine essays kept current (Threshold Discipline, Bankroll and Variance, No Forced Action, Process Over Outcomes)                                                                  | Unchanged URLs, full free body, still in sitemap                                                                                                                                    |
| 6 doctrine essays archived with **no text edits** (Make Our Number First, Model vs KEI vs Market, CLV Is a Diagnostic, Information Has Tiers, Price Matters, From Simulation to Price) | Same URLs still resolve. Shown as **Archived — this note is not current desk copy.** Dropped from sitemap/search. Present-tense product claims writers can revise and re-gate later |
| 5 August desk notes                                                                                                                                                                    | Same URLs still resolve. Archived (review-by passed). Dropped from sitemap/search                                                                                                   |

**Documented changes vs prior production:**

- This Week no longer falls back to stale August notes as “open notes.”
- Pro note bodies are stripped before public render; Pro URLs are noindex and out of the sitemap.
- Archived notes get an archive banner that is true for both expiry and manual archive. Metadata titles, descriptions, and OG previews are prefixed `Archived — `.
- Launch-2027 packets remain unpublished.

Publish nothing new from this workflow until a later CoS publish PR.

---

## Known limitation

Pro article bodies currently live in this public repository (TypeScript catalog). Anyone who can read the GitHub repo can read that copy. Server-side redaction only protects public site payloads, search, sitemap, and metadata. **Moving Pro bodies out of the public repo is an owner decision.** Do not add any new Pro article text in this repo while that limitation stands.
