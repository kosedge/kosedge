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
  "process-over-outcomes",
  "from-simulation-to-price",
  "nfl-week-premarket-disagreement",
  "cfb-survivor-trap-spots",
  "mlb-injury-reprice-logic",
  "nba-process-note-thin-slate",
  "cbb-market-vs-power",
] as const;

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

export function isLegacyGrandfatheredSlug(slug: string): boolean {
  return LEGACY_SLUG_SET.has(slug);
}

function legacyRecord(args: {
  slug: string;
  kind: InsightPublishRecord["kind"];
  tier: InsightPublishRecord["tier"];
  state: InsightPublishRecord["state"];
  publishAt: string;
  expiresAt?: string;
}): InsightPublishRecord {
  if (!isLegacyGrandfatheredSlug(args.slug)) {
    throw new Error(`legacy grandfather does not cover ${args.slug}`);
  }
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
    },
  };
}

function legacyDoctrine(slug: string): InsightPublishRecord {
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
  slug: string;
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
 *
 * Doctrine kept current: Threshold Discipline, Bankroll and Variance,
 * No Forced Action, Process Over Outcomes. The other six doctrine essays
 * are archived (no text edits) because they make present-tense product
 * claims the desk cannot back today.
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
  "process-over-outcomes": legacyDoctrine("process-over-outcomes"),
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
