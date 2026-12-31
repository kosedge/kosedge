import type {
  InsightArticle,
  InsightKind,
  InsightTier,
} from "@/lib/insights/types";

/**
 * Reader-facing publish states. Unknown or missing values fail closed.
 * `expired` may also be derived when now is past expiresAt / reviewBy,
 * or set directly for a manual archive (no review date implied).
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

/** Only Riley Nash may issue a new Insights CLEAR. */
export const RILEY_NASH_EDITOR = "Riley Nash" as const;

export type InsightFactGateSources = {
  /** Repo-relative path to the filed source markdown. */
  sourceMdPath: string;
  /** SHA-256 hex of those exact file bytes. */
  sourceMdSha256: string;
  /** Repo-relative path to Riley's filed gate note. */
  gateNotePath: string;
  /** SHA-256 hex of the gate-note file bytes. */
  gateNoteSha256: string;
};

/**
 * A CLEAR binds to the sha256 of the filed source .md bytes, plus the
 * gate-note path and that note's sha256. Catalog-field hashes are not a CLEAR.
 */
export type InsightFactGateClearance = {
  /** Binding hash: sha256(sourceMdSha256 + gateNotePath + gateNoteSha256). */
  contentHash: string;
  /** ISO-8601 stamp, America/New_York. */
  clearedAt: string;
  editor: typeof RILEY_NASH_EDITOR;
  verdict: "CLEAR";
  sources: InsightFactGateSources;
};

export const LEGACY_GRANDFATHER_STATUS = "LEGACY_GRANDFATHERED" as const;

export type InsightLegacyGrandfather = {
  status: typeof LEGACY_GRANDFATHER_STATUS;
  recordedAt: string;
};

export type InsightPublishRecord = {
  slug: string;
  kind: InsightKind;
  state: InsightPublishState;
  tier: InsightTier;
  /** New CLEARs only. Existing live copy uses `legacy` instead. */
  factGate?: InsightFactGateClearance | null;
  /** Existing catalog only — never stored as CLEAR. */
  legacy?: InsightLegacyGrandfather | null;
  /** When state is scheduled, readers see the article only at/after this instant. */
  publishAt?: string | null;
  /** After this instant, treat as archived — not current. */
  expiresAt?: string | null;
  /** Alias for expiresAt when the desk wants a review-by rather than a hard kill. */
  reviewBy?: string | null;
  /** Grandfather of already-live copy. Not a Riley CLEAR. */
  migration?: "legacy-published-20261231";
};

export type InsightSourceBytesReader = (
  repoRelativePath: string,
) => Buffer | null;

export type InsightPublishContext = {
  articles: InsightArticle[];
  records: Readonly<Record<string, InsightPublishRecord>>;
  now?: Date;
  readSourceBytes?: InsightSourceBytesReader;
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
  /** True only when a review-by / expiry instant actually passed. */
  needsReview: boolean;
  article: InsightArticle;
  record: InsightPublishRecord;
  bodyRedacted: boolean;
};

export type InsightReaderView = InsightHiddenView | InsightVisibleView;

export const INSIGHTS_PUBLISH_TZ = "America/New_York";

export const LEGACY_MIGRATION = "legacy-published-20261231" as const;
