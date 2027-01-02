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

/**
 * Minimal committed attestation. Riley files the full gate note
 * internally; only this JSON is committed to the public repo.
 * `gateNotePath` is an internal reference string — the evaluator
 * does not read that file.
 */
export type InsightClearanceAttestation = {
  slug: string;
  verdict: string;
  editor: string;
  sourceMdSha256: string;
  catalogSha256: string;
  gateNoteSha256: string;
  gateNotePath: string;
  clearedAt: string;
  /** Test-only. Production rejects fixture attestations. */
  fixture?: boolean;
};

export const LEGACY_GRANDFATHER_STATUS = "LEGACY_GRANDFATHERED" as const;

export type InsightLegacyGrandfather = {
  status: typeof LEGACY_GRANDFATHER_STATUS;
  recordedAt: string;
  /** Frozen hashRenderedCatalog at grandfather time. */
  contentHash: string;
};

export type InsightPublishRecord = {
  slug: string;
  kind: InsightKind;
  state: InsightPublishState;
  tier: InsightTier;
  /**
   * Repo-relative path to the committed attestation JSON
   * (`content/insights/clearances/<slug>.json`). Required for new CLEARs.
   */
  attestationPath?: string | null;
  /** Repo-relative path to the filed source markdown. Required for new CLEARs. */
  sourceMdPath?: string | null;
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
  /**
   * Honor attestations marked `fixture` or stored under `__tests__/`.
   * Defaults to true only when NODE_ENV==='test'. Production rejects fixtures.
   */
  honorFixtureClearances?: boolean;
  /**
   * Override INSIGHTS_PRO_BODY_SOURCE. Missing/unknown still fail closed
   * to `none`. `local-dev` is rejected when NODE_ENV==='production'.
   */
  proBodySource?: string | null;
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
  /**
   * True when the configured ProBodySource did not attach a Pro body
   * (production default `none`, or the private stub). Page shows
   * "Pro article coming soon" instead of the lock CTA or the body.
   */
  bodyWithheld: boolean;
};

export type InsightReaderView = InsightHiddenView | InsightVisibleView;

export const INSIGHTS_PUBLISH_TZ = "America/New_York";

export const LEGACY_MIGRATION = "legacy-published-20261231" as const;
