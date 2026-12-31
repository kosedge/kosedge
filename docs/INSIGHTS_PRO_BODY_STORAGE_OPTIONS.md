# Insights Pro body storage options

**Status:** Draft options. This document does **not** choose a paid vendor.  
**Date:** 2026-12-31  
**Code:** `INSIGHTS_PRO_BODY_SOURCE` (`none` | `local-dev` | `private` stub)

Pro Insights bodies currently live in this **public** repository (TypeScript catalog under `apps/web/lib/insights/content/`, and any future markdown under `content/`). Server-side redaction only protects public site payloads, search, sitemap, and metadata. Anyone who can read GitHub can read that copy.

**Git history already exposes existing bodies.** Deleting files on `HEAD` does not unpublish them. Removing bodies from history is a separate owner decision and is **not** done in the PR that lands this document.

This PR does **not** delete or move existing content. Production defaults to `none`: Pro articles list with title and teaser only; the body is never served; the page shows a neutral “Pro article coming soon” state. `local-dev` may read in-repo bodies when `NODE_ENV !== "production"` (including tests). A `private` stub is documented below and performs no network I/O.

---

## Recommendation

**Free-only at launch, plus a private source later.**

1. Ship with `INSIGHTS_PRO_BODY_SOURCE=none` (the production default). Free doctrine and free desk notes are unchanged. Pro rows may list as teasers; paying members see “Pro article coming soon” until a private store is wired.
2. Do not add new Pro article text to this public repo. The CI guard fails if a _new_ (unlisted) Pro-marked file under `content/` has a body longer than its teaser. Existing listed slugs are warn-only unless `--fail-existing` is set.
3. When the owner picks a store, implement the `private` stub against `INSIGHTS_PRO_BODY_PRIVATE_URL` (name only — no credentials in this repo) and keep the CLEAR / `catalogSha256` binding described below.

Cost of this path: **$0** incremental. No new vendor.

---

## Options

### 1. Free-only at launch

|                             |                                                                                                                                                                                                                                                                                                                                                           |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **What**                    | Do not serve Pro bodies. Catalog may still contain legacy Pro copy for hash binding until the owner removes it.                                                                                                                                                                                                                                           |
| **Cost**                    | $0                                                                                                                                                                                                                                                                                                                                                        |
| **Security**                | New Pro copy is not added to git. Existing copy remains in git history. Site/API payloads do not include Pro bodies when source is `none`.                                                                                                                                                                                                                |
| **Effort**                  | Done in this PR (`none` default + coming-soon UI + CI guard).                                                                                                                                                                                                                                                                                             |
| **Attestation sha binding** | Unchanged. CLEAR / `LEGACY_GRANDFATHERED` still hash the **catalog article** (including any in-repo body fields) _before_ `ProBodySource.apply`. Expiry, `tier` / `isPro`, and Riley `CLEAR` still fail closed. When bodies are later removed from the catalog, restamp `catalogSha256` (or drop LEGACY and re-CLEAR) the same as any other catalog edit. |

### 2. Private GitHub repo fetched at build time

|                             |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **What**                    | Move Pro markdown to a private repo. CI or the Next build fetches those files with a deploy-scoped token and materializes bodies only in the private build environment / server runtime. Public repo keeps teasers, slugs, and attestation JSON (hashes only).                                                                                                                                                                                                                                                                                                                               |
| **Cost**                    | Unknown incremental. A private repo is typically included in an existing GitHub org plan; Actions minutes and a fine-grained PAT or GitHub App are the usual extras. Do not put the token in this public repo.                                                                                                                                                                                                                                                                                                                                                                               |
| **Security**                | Bodies are not in the public tree. Git history of _this_ repo still has old copy until rewritten. The fetch token must be server/CI only. Do not trace Pro markdown into the public client bundle.                                                                                                                                                                                                                                                                                                                                                                                           |
| **Effort**                  | Medium: private repo, deploy secret, replace the `private` stub’s no-op `apply` with a server-side read, file-tracing for the fetched tree.                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Attestation sha binding** | Keep `content/insights/clearances/<slug>.json` public. `sourceMdSha256` is the sha256 of the **private** source bytes (same algorithm as today). `catalogSha256` is the sha256 of the rendered catalog fields **after** the private body is merged, using `hashRenderedCatalog` (includes `tier` / `isPro`, title, body, `publishAt`, `expiresAt`, `reviewBy`). `gateNoteSha256` stays an internal Riley note, not committed. Fixture CLEAR still rejected in production. A body edit in the private repo that is not reflected in `catalogSha256` fails closed (`clearance_hash_mismatch`). |

### 3. Vercel Blob (private)

|                             |                                                                                                                                                                                                                                                                                                                                                                                 |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **What**                    | Store each Pro body as a private blob. Server-side Insights routes fetch by slug. Public repo keeps teasers + attestation JSON.                                                                                                                                                                                                                                                 |
| **Cost**                    | Unknown. Vercel Blob is a usage-based paid add-on; price depends on storage, bandwidth, and operations. Owner decides later; this PR adds no Blob dependency and spends nothing.                                                                                                                                                                                                |
| **Security**                | Private blobs are not in git. Access tokens stay in the Vercel project (not this repo). Fetch only on the server. Same git-history caveat as (2).                                                                                                                                                                                                                               |
| **Effort**                  | Medium: blob layout, token, stub → fetch in `PrivateProBodySource.apply`, cache, fail closed on missing/timeout. No client SDK required.                                                                                                                                                                                                                                        |
| **Attestation sha binding** | Same as (2): hash the **bytes that will render**. Either (a) download the blob during CLEAR and Riley stamps `catalogSha256` / `sourceMdSha256` of those bytes, or (b) store a `bodySha256` next to the blob and copy it into the public attestation. Prefer (a) so the existing `hashRenderedCatalog` contract does not fork. Expiry and `tier` remain inside `catalogSha256`. |

### 4. Headless CMS

|                             |                                                                                                                                                                                                                                                                                                                                                                              |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **What**                    | Pro copy in a CMS (Sanity, Contentful, etc.) with a non-public API. Server-side fetch at request or build.                                                                                                                                                                                                                                                                   |
| **Cost**                    | Unknown (vendor-dependent; some have free tiers, most paid plans are usage- or seat-based). Owner chooses the vendor later. This PR adds no CMS client.                                                                                                                                                                                                                      |
| **Security**                | Depends on the vendor’s private-API and preview-token model. Tokens must not ship to the browser. CMS drafts must not publish without Riley CLEAR.                                                                                                                                                                                                                           |
| **Effort**                  | High relative to (2)/(3): schema, webhooks, preview vs publish, mapping CMS fields onto `InsightArticle`.                                                                                                                                                                                                                                                                    |
| **Attestation sha binding** | Snapshot the CMS entry to canonical JSON (same fields as `insightContentCanonicalJson`) at CLEAR time; stamp `catalogSha256` of that snapshot. Store the CMS entry id in `sourceMdPath` or a dedicated field. A later CMS edit that changes rendered fields must fail closed until Riley re-CLEARs. Do not treat the CMS “published” flag as a substitute for Riley `CLEAR`. |

---

## How the current code fails closed

| Selector                  | Env                         | Behavior                                                       |
| ------------------------- | --------------------------- | -------------------------------------------------------------- |
| missing / blank / unknown | any                         | `none` — no Pro body served                                    |
| `none`                    | any                         | `none`                                                         |
| `local-dev`               | `NODE_ENV === "production"` | ignored → `none`                                               |
| `local-dev`               | development or test         | serve in-repo catalog bodies; audience redaction still applies |
| `private`                 | any                         | stub: no fetch, no credentials, no Pro body                    |

T8 (uncertified NFL forecast leak), sitemap/search/OG Pro-body exclusion, server-side `redactInsightBody` for non-Pro audiences, and LEGACY / CLEAR hashing are unchanged. Free articles are unaffected.

Env names only (no values committed, no Vercel/Railway changes in this PR):

- `INSIGHTS_PRO_BODY_SOURCE`
- `INSIGHTS_PRO_BODY_PRIVATE_URL` (documented for a future fetch; the stub does not read it)
