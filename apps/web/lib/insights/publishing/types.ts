import type {
  InsightArticle,
  InsightKind,
  InsightTier,
} from "@/lib/insights/types";

/**
 * Reader-facing publish states. Unknown or missing values fail closed.
 * `expired` may also be derived when now is past expiresAt / reviewBy.
 */
export const INSIGHT_PUBLISH_STATES = [
  "draft",
  "fact_gate_cleared",
  "scheduled",
  "published",
  "expired",
  "withdrawn",
] as const;

export type InsightPublishState = (typeof INSIGHT_PUBLISH_STATES)[number];

export type InsightAudience = "anonymous" | "free" | "pro";

export type InsightFactGateClearance = {
  /** SHA-256 hex of the canonical article content. */
  contentHash: string;
  /** ISO-8601 stamp, America/New_York. */
  clearedAt: string;
  /** Editor identity (e.g. riley-nash). Never a writer self-CLEAR. */
  editor: string;
  /** Only CLEAR may reach readers. Kickback is not a clearance. */
  verdict: "CLEAR";
};

export type InsightPublishRecord = {
  slug: string;
  kind: InsightKind;
  state: InsightPublishState;
  tier: InsightTier;
  factGate?: InsightFactGateClearance | null;
  /** When state is scheduled, readers see the article only at/after this instant. */
  publishAt?: string | null;
  /** After this instant, treat as archived (needs review) — not current. */
  expiresAt?: string | null;
  /** Alias for expiresAt when the desk wants a review-by rather than a hard kill. */
  reviewBy?: string | null;
  /** Grandfather of already-live copy. Not a new Riley CLEAR. */
  migration?: "legacy-published-20261231";
};

export type InsightPublishContext = {
  articles: InsightArticle[];
  records: Readonly<Record<string, InsightPublishRecord>>;
  now?: Date;
};

export type InsightHideReason =
  | "missing_article"
  | "missing_record"
  | "missing_state"
  | "unknown_state"
  | "missing_clearance"
  | "invalid_clearance"
  | "clearance_hash_mismatch"
  | "invalid_timestamp"
  | "draft"
  | "fact_gate_cleared"
  | "scheduled"
  | "withdrawn";

export type InsightHiddenView = {
  ok: false;
  slug: string;
  reason: InsightHideReason;
};

export type InsightVisibleView = {
  ok: true;
  slug: string;
  visibility: "current" | "archived";
  needsReview: boolean;
  article: InsightArticle;
  record: InsightPublishRecord;
  bodyRedacted: boolean;
};

export type InsightReaderView = InsightHiddenView | InsightVisibleView;

export const INSIGHTS_PUBLISH_TZ = "America/New_York";

export const LEGACY_MIGRATION = "legacy-published-20261231" as const;
