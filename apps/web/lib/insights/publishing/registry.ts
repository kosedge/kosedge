import type { InsightPublishRecord } from "./types";
import { LEGACY_MIGRATION } from "./types";

const LEGACY_CLEARED_AT = "2026-12-31T12:00:00-05:00";

function legacyDoctrine(
  slug: string,
  contentHash: string,
): InsightPublishRecord {
  return {
    slug,
    kind: "doctrine",
    state: "published",
    tier: "free",
    migration: LEGACY_MIGRATION,
    publishAt: "2026-08-08T12:00:00-04:00",
    factGate: {
      contentHash,
      clearedAt: LEGACY_CLEARED_AT,
      editor: LEGACY_MIGRATION,
      verdict: "CLEAR",
    },
  };
}

function legacyDeskNote(args: {
  slug: string;
  tier: "free" | "pro";
  publishAt: string;
  expiresAt: string;
  contentHash: string;
}): InsightPublishRecord {
  return {
    slug: args.slug,
    kind: "desk-note",
    state: "published",
    tier: args.tier,
    migration: LEGACY_MIGRATION,
    publishAt: args.publishAt,
    expiresAt: args.expiresAt,
    reviewBy: args.expiresAt,
    factGate: {
      contentHash: args.contentHash,
      clearedAt: LEGACY_CLEARED_AT,
      editor: LEGACY_MIGRATION,
      verdict: "CLEAR",
    },
  };
}

/**
 * Publish records for Insights articles that already exist in
 * `doctrine.ts` / `desk-notes.ts`.
 *
 * Adding a new article to the catalog does **not** publish it. Missing
 * records fail closed. Hashes are literals — editing content without
 * restamping CLEAR hides the article.
 *
 * Grandfather (`legacy-published-20261231`) is forward-only for copy that
 * was already live. It is not a new Riley CLEAR.
 */
export const INSIGHT_PUBLISH_REGISTRY: Readonly<
  Record<string, InsightPublishRecord>
> = {
  "make-our-number-first": legacyDoctrine(
    "make-our-number-first",
    "c019d6cecbb366f7267acc443a8aa2d3d6dc27ba11b3876239b0d220683d98eb",
  ),
  "model-vs-kei-vs-market": legacyDoctrine(
    "model-vs-kei-vs-market",
    "975c6e3fcca7dc16a9db7dca3cddc157e573621d6a04040388739b28095bdf53",
  ),
  "threshold-discipline": legacyDoctrine(
    "threshold-discipline",
    "36720fac71bdb0a5e169da1d8800d0b4ff35c1f33862122fe5fe130ce3c517c0",
  ),
  "clv-is-a-diagnostic": legacyDoctrine(
    "clv-is-a-diagnostic",
    "8e46ade3f479b8d1841804dc247e66b0ee48da5df8dab839fafde464ac7fef2b",
  ),
  "information-has-tiers": legacyDoctrine(
    "information-has-tiers",
    "02c36ec9654cfbb16c461870d9fcf4f7a4fe35045d69b7f5e2f32c61dc385c97",
  ),
  "price-matters": legacyDoctrine(
    "price-matters",
    "3aef747087aca1bbaee4ac0dc9c892191e9da18e632620c3506f1aa41f0dcefd",
  ),
  "bankroll-and-variance": legacyDoctrine(
    "bankroll-and-variance",
    "de51999e9aba7d74d65a35d494298ecc00a6787630a5ca9cd2b9fc7b63a308f8",
  ),
  "no-forced-action": legacyDoctrine(
    "no-forced-action",
    "c1eb7743a2385250f8aaa1b1c6226503ec009713658ec8944a342f540397211f",
  ),
  "process-over-outcomes": legacyDoctrine(
    "process-over-outcomes",
    "2e840248420479cb5ce39e575921d19e63896a433aace4ef9f5b351a4d8cc6e4",
  ),
  "from-simulation-to-price": legacyDoctrine(
    "from-simulation-to-price",
    "87dcaa981b03345da02a63dee5c83a1bedf39adba935c133473882d3f913fed5",
  ),
  "nfl-week-premarket-disagreement": legacyDeskNote({
    slug: "nfl-week-premarket-disagreement",
    tier: "free",
    publishAt: "2026-08-04T12:00:00-04:00",
    expiresAt: "2026-08-18T23:59:59.999-04:00",
    contentHash:
      "92b8d32db7d19370fa50ad0d3bab0568c3bec39be39d603114f8111f29f8e1fb",
  }),
  "cfb-survivor-trap-spots": legacyDeskNote({
    slug: "cfb-survivor-trap-spots",
    tier: "free",
    publishAt: "2026-08-05T12:00:00-04:00",
    expiresAt: "2026-08-19T23:59:59.999-04:00",
    contentHash:
      "e17f1acfbeb9874ae8a1d147107f6b9adf440a722134bcae38a5e853883717cd",
  }),
  "mlb-injury-reprice-logic": legacyDeskNote({
    slug: "mlb-injury-reprice-logic",
    tier: "pro",
    publishAt: "2026-08-06T12:00:00-04:00",
    expiresAt: "2026-08-20T23:59:59.999-04:00",
    contentHash:
      "5075f614490dc0cae48c508d8b78e0d94c43e6bb2d78b9900541e4952dd2b407",
  }),
  "nba-process-note-thin-slate": legacyDeskNote({
    slug: "nba-process-note-thin-slate",
    tier: "pro",
    publishAt: "2026-08-07T12:00:00-04:00",
    expiresAt: "2026-08-21T23:59:59.999-04:00",
    contentHash:
      "c655f66f6d9049cc7644e578047a78e978caa07a9244ceaabce684871b7a8710",
  }),
  "cbb-market-vs-power": legacyDeskNote({
    slug: "cbb-market-vs-power",
    tier: "pro",
    publishAt: "2026-08-03T12:00:00-04:00",
    expiresAt: "2026-08-17T23:59:59.999-04:00",
    contentHash:
      "9ce67a865c6e2a8cde7e93f3d62877e18b2a587b96a0f6c61d7c4f88954b24f0",
  }),
};
