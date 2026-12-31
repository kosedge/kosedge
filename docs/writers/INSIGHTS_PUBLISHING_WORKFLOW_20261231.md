# Insights publishing workflow — 2026-12-31

**Owner:** Riley Nash (fact gate) · CoS (schedule / publish)  
**Status:** Workflow only. This PR does **not** publish new articles.  
**Timezone:** America/New_York  
**Code:** `apps/web/lib/insights/publishing/`

An Insights article reaches readers only when **all** of the following hold:

1. It exists in the catalog (`doctrine.ts` or `desk-notes.ts`).
2. It has a publish record in `INSIGHT_PUBLISH_REGISTRY`.
3. The record state is `published`, or `scheduled` with `now >= publishAt`, or derived `expired` (archived).
4. A fact-gate **CLEAR** is stored against a SHA-256 hash of the **exact** editorial content.
5. That hash still matches. Any edit invalidates CLEAR.

Unknown or missing state, missing record, missing CLEAR, kickback, or hash mismatch → **fail closed** (not found / not listed). Draft and fact-gate-cleared never reach readers.

---

## Inventory (reuse, do not rebuild)

| Part                                                                                  | Class                                                        | Notes                                                              |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------ |
| `/insights`, doctrine, notes, sports routes + cards                                   | **EXISTING AND VERIFIED**                                    | Production 200s; `content.test.ts`, `upgrade-cta-boundary.test.ts` |
| `InsightArticle` + free/Pro `tier` + `isEntitledProUser()`                            | **EXISTING AND VERIFIED**                                    | UI lock reused; now also strips Pro bodies server-side             |
| Sitemap Insights URLs                                                                 | **EXISTING AND VERIFIED** (behavior change documented below) | `lib/seo.ts` now lists only **current free** readable articles     |
| `docs/writers/EDITOR_FACT_GATE.md`                                                    | **EXISTING AND VERIFIED**                                    | Product law. This workflow is the Insights publish hook            |
| Launch packets `content/writers/launch-2027/` + `LAUNCH_CONTENT_CALENDAR_20270102.md` | **EXISTING BUT UNVERIFIED**                                  | Riley **SIT**. Not in the Insights catalog. Do not publish         |
| Publish states + content-hash CLEAR + expiry                                          | **MISSING → added here**                                     | Engine + registry. No new articles                                 |
| MDX `apps/web/content/insights/*.mdx` + `lib/mdx.ts`                                  | **SUPERSEDED**                                               | Not wired to `/insights` routes                                    |
| Numbered pillars `lib/insights/pillars/`                                              | **SUPERSEDED**                                               | Deprecated; public UI uses doctrine + desk notes                   |

---

## States

| State                                        | Readers                                                                                     |
| -------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `draft`                                      | Hidden                                                                                      |
| `fact_gate_cleared`                          | Hidden (CLEAR recorded; not scheduled)                                                      |
| `scheduled`                                  | Hidden until `publishAt`; then treated as published                                         |
| `published`                                  | Current, if CLEAR hash matches and not past `expiresAt` / `reviewBy`                        |
| `expired` (or past `expiresAt` / `reviewBy`) | Archived — URL may still resolve with an archive banner; not current; not in sitemap/search |
| `withdrawn`                                  | Hidden                                                                                      |
| missing / unknown                            | Hidden                                                                                      |

---

## How an editor loads a cleared article

Do **not** copy `content/writers/launch-2027/` into Insights. Do **not** add a new catalog row unless CoS opens a later publish PR.

For copy that already lives in `apps/web/lib/insights/content/`:

1. **File** the article in `doctrine.ts` or `desk-notes.ts`. Leave it out of the registry (or set `state: "draft"`). It cannot reach readers.
2. **Riley** runs `docs/writers/EDITOR_FACT_GATE.md` A–F. Voice stays untouched. Unverified → KICK BACK. Do not invent.
3. **On CLEAR**, compute the content hash from `apps/web`:

   ```ts
   import { getArticleBySlug } from "@/lib/insights/content";
   import { hashInsightContent } from "@/lib/insights/publishing";

   hashInsightContent(getArticleBySlug("<slug>")!);
   ```

   Or run `pnpm --filter @kosedge/web exec vitest run __tests__/lib/insights/publishing.test.ts`. The migration test fails if the stored hash no longer matches the catalog.

4. **Stamp** `INSIGHT_PUBLISH_REGISTRY[<slug>]`:

   ```ts
   {
     slug: "<slug>",
     kind: "desk-note", // or "doctrine"
     state: "fact_gate_cleared",
     tier: "free", // or "pro"
     factGate: {
       contentHash: "<64-char sha256 hex>",
       clearedAt: "<ISO America/New_York>",
       editor: "riley-nash",
       verdict: "CLEAR",
     },
   }
   ```

5. **CoS** sets `publishAt` and flips `state` to `scheduled` or `published`. Set `expiresAt` / `reviewBy` on time-sensitive desk notes so they cannot look current after that instant.
6. **If anyone edits the article**, the hash no longer matches. Readers see nothing until Riley CLEARs the new bytes and the registry hash is restamped.

Pro `tier` articles: teasers may list; **bodies never** go in public payloads, search, sitemap, or metadata. Entitlement is `isEntitledProUser()` (open-access preview is ignored).

---

## Existing live articles (this PR)

Forward-only grandfather `legacy-published-20261231`. **Not** a new Riley CLEAR.

| Set                 | Reader behavior                                                                                                                          |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| 10 doctrine essays  | Unchanged URLs, full free body, still in sitemap                                                                                         |
| 5 August desk notes | Same URLs still resolve. Shown as **Archived — needs review**, not as This Week. Dropped from sitemap/search so they do not look current |

**Documented changes vs prior production:**

- This Week no longer falls back to stale August notes as “open notes.”
- Pro note bodies are stripped before public render; Pro URLs are noindex and out of the sitemap.
- Expired/review-by notes get an archive banner.
- Launch-2027 packets remain unpublished.

Publish nothing new from this workflow until a later CoS publish PR.
