import {
  LEGACY_GRANDFATHER_STATUS,
  LEGACY_MIGRATION,
  type InsightPublishRecord,
} from "./types";

const LEGACY_RECORDED_AT = "2026-12-31T12:00:00-05:00";

/** Frozen allowlist. LEGACY_GRANDFATHERED covers only these existing articles. */
export const LEGACY_GRANDFATHERED_SLUGS = [
  "make-our-number-first",
  "model-vs-kei-vs-market",
  "threshold-discipline",
  "clv-is-a-diagnostic",
  "information-has-tiers",
  "price-matters",
  "bankroll-and-variance",
  "no-forced-action",
  "from-simulation-to-price",
  "nfl-week-premarket-disagreement",
  "cfb-survivor-trap-spots",
  "mlb-injury-reprice-logic",
  "nba-process-note-thin-slate",
  "cbb-market-vs-power",
] as const;

export type LegacyGrandfatheredSlug =
  (typeof LEGACY_GRANDFATHERED_SLUGS)[number];

/**
 * Frozen hashRenderedCatalog values at grandfather time.
 * Do not restamp after an edit — an edited legacy article is hidden
 * until it is converted off LEGACY and Riley issues a CLEAR attestation.
 */
export const LEGACY_CONTENT_HASHES: Record<LegacyGrandfatheredSlug, string> = {
  "make-our-number-first":
    "209b505f8edfe784a7dc783fee2f50f670d370d136a33a090e01b99fe02838b5",
  "model-vs-kei-vs-market":
    "3ef8ae5e1fb2da4090536d5707323c517212e7e29a49a4fc9d140edfb5081fdc",
  "threshold-discipline":
    "2929826289acd032362f062eb5c253c38a9e0b2170011b08b7f1cd19b222560e",
  "clv-is-a-diagnostic":
    "64a011c01060184a700ac8cdf309b22d70f1c177ed66898a4655e779eec0f7b7",
  "information-has-tiers":
    "4bd7b66c2270abda487fc1f6dae9c8d19b31eab99d090f1febe3b201cce7d75b",
  "price-matters":
    "9db8a32f609e59a2370cf7562f2d3725b06aeac267d1982170160ff9310d01cd",
  "bankroll-and-variance":
    "e5c89420c258275a47673aed25a793a475e539f363222f047078c9b346f8a56f",
  "no-forced-action":
    "84cf0f1b89100c0979615b7a0624b1439036639fb9ec095bc8c27df64b4b7bbb",
  "from-simulation-to-price":
    "52964cbee28768ed4449cdc86d19396e158561fd94383df595db1b8ea19f38b6",
  "nfl-week-premarket-disagreement":
    "bfce60a393cd46b8109d176a48e7f0f44476848f292ff550d9c72942b382f29c",
  "cfb-survivor-trap-spots":
    "0b6b53f09dd5720edb93af899d0c7795a6e52ea24a34584134e0c3ced09380ed",
  "mlb-injury-reprice-logic":
    "1901b2e624c9b8ad602b77a47dfb264f76d232985cd5b7035bccd64b4d109e52",
  "nba-process-note-thin-slate":
    "e3c33f3feacc2034520b535d9074064774c58bb3a78f93355ada43b7ba6fffec",
  "cbb-market-vs-power":
    "2f106775ed2d75eff9bfcf1867dab37a4fe0281f9caf2a1ede6295c5189c9b52",
};

/** Filed source for Process Over Outcomes. Riley attestation JSON is not in this PR. */
export const PROCESS_OVER_OUTCOMES_SOURCE_MD_PATH =
  "content/writers/insights/process-over-outcomes.md";

export const CURRENT_DOCTRINE_SLUGS = [
  "threshold-discipline",
  "bankroll-and-variance",
  "no-forced-action",
  "process-over-outcomes",
] as const;

export const ARCHIVED_DOCTRINE_SLUGS = [
  "make-our-number-first",
  "model-vs-kei-vs-market",
  "clv-is-a-diagnostic",
  "information-has-tiers",
  "price-matters",
  "from-simulation-to-price",
] as const;

const LEGACY_SLUG_SET = new Set<string>(LEGACY_GRANDFATHERED_SLUGS);
const ARCHIVED_DOCTRINE_SET = new Set<string>(ARCHIVED_DOCTRINE_SLUGS);

export function isLegacyGrandfatheredSlug(
  slug: string,
): slug is LegacyGrandfatheredSlug {
  return LEGACY_SLUG_SET.has(slug);
}

function legacyRecord(args: {
  slug: LegacyGrandfatheredSlug;
  kind: InsightPublishRecord["kind"];
  tier: InsightPublishRecord["tier"];
  state: InsightPublishRecord["state"];
  publishAt: string;
  expiresAt?: string;
}): InsightPublishRecord {
  return {
    slug: args.slug,
    kind: args.kind,
    state: args.state,
    tier: args.tier,
    migration: LEGACY_MIGRATION,
    publishAt: args.publishAt,
    expiresAt: args.expiresAt ?? null,
    reviewBy: args.expiresAt ?? null,
    legacy: {
      status: LEGACY_GRANDFATHER_STATUS,
      recordedAt: LEGACY_RECORDED_AT,
      contentHash: LEGACY_CONTENT_HASHES[args.slug],
    },
  };
}

function legacyDoctrine(slug: LegacyGrandfatheredSlug): InsightPublishRecord {
  const archived = ARCHIVED_DOCTRINE_SET.has(slug);
  return legacyRecord({
    slug,
    kind: "doctrine",
    tier: "free",
    state: archived ? "expired" : "published",
    publishAt: "2026-08-08T12:00:00-04:00",
  });
}

function legacyDeskNote(args: {
  slug: LegacyGrandfatheredSlug;
  tier: "free" | "pro";
  publishAt: string;
  expiresAt: string;
}): InsightPublishRecord {
  return legacyRecord({
    slug: args.slug,
    kind: "desk-note",
    tier: args.tier,
    state: "published",
    publishAt: args.publishAt,
    expiresAt: args.expiresAt,
  });
}

/**
 * Publish records for Insights articles that already exist in
 * `doctrine.ts` / `desk-notes.ts`.
 *
 * Adding a new article to the catalog does **not** publish it. Missing
 * records fail closed. Existing rows are LEGACY_GRANDFATHERED — never CLEAR.
 * An edited legacy essay is hidden (hash mismatch) until it leaves LEGACY
 * and Riley issues a CLEAR attestation.
 *
 * Doctrine kept current: Threshold Discipline, Bankroll and Variance,
 * No Forced Action. Process Over Outcomes left LEGACY after the CLV
 * Tracker link removal; source `.md` is filed, attestation JSON is not
 * in this PR (Riley will send it). Hidden until that CLEAR lands.
 * The other six doctrine essays are archived (no text edits).
 */
export const INSIGHT_PUBLISH_REGISTRY: Readonly<
  Record<string, InsightPublishRecord>
> = {
  "make-our-number-first": legacyDoctrine("make-our-number-first"),
  "model-vs-kei-vs-market": legacyDoctrine("model-vs-kei-vs-market"),
  "threshold-discipline": legacyDoctrine("threshold-discipline"),
  "clv-is-a-diagnostic": legacyDoctrine("clv-is-a-diagnostic"),
  "information-has-tiers": legacyDoctrine("information-has-tiers"),
  "price-matters": legacyDoctrine("price-matters"),
  "bankroll-and-variance": legacyDoctrine("bankroll-and-variance"),
  "no-forced-action": legacyDoctrine("no-forced-action"),
  "process-over-outcomes": {
    slug: "process-over-outcomes",
    kind: "doctrine",
    state: "published",
    tier: "free",
    sourceMdPath: PROCESS_OVER_OUTCOMES_SOURCE_MD_PATH,
    attestationPath: "content/insights/clearances/process-over-outcomes.json",
    publishAt: "2026-08-08T12:00:00-04:00",
    expiresAt: null,
    reviewBy: null,
  },
  "from-simulation-to-price": legacyDoctrine("from-simulation-to-price"),
  "nfl-week-premarket-disagreement": legacyDeskNote({
    slug: "nfl-week-premarket-disagreement",
    tier: "free",
    publishAt: "2026-08-04T12:00:00-04:00",
    expiresAt: "2026-08-18T23:59:59.999-04:00",
  }),
  "cfb-survivor-trap-spots": legacyDeskNote({
    slug: "cfb-survivor-trap-spots",
    tier: "free",
    publishAt: "2026-08-05T12:00:00-04:00",
    expiresAt: "2026-08-19T23:59:59.999-04:00",
  }),
  "mlb-injury-reprice-logic": legacyDeskNote({
    slug: "mlb-injury-reprice-logic",
    tier: "pro",
    publishAt: "2026-08-06T12:00:00-04:00",
    expiresAt: "2026-08-20T23:59:59.999-04:00",
  }),
  "nba-process-note-thin-slate": legacyDeskNote({
    slug: "nba-process-note-thin-slate",
    tier: "pro",
    publishAt: "2026-08-07T12:00:00-04:00",
    expiresAt: "2026-08-21T23:59:59.999-04:00",
  }),
  "cbb-market-vs-power": legacyDeskNote({
    slug: "cbb-market-vs-power",
    tier: "pro",
    publishAt: "2026-08-03T12:00:00-04:00",
    expiresAt: "2026-08-17T23:59:59.999-04:00",
  }),
};
