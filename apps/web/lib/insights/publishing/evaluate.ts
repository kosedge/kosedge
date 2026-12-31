import { DOCTRINE } from "@/lib/insights/content/doctrine";
import { DESK_NOTES } from "@/lib/insights/content/desk-notes";
import type { InsightArticle } from "@/lib/insights/types";
import { canReadProInsightBody } from "./audience";
import {
  isFixtureAttestation,
  isRileyClearVerdict,
  loadClearanceAttestation,
  shouldHonorFixtureClearances,
} from "./attestation";
import {
  defaultReadSourceBytes,
  hashRenderedCatalog,
  hashUtf8Bytes,
  isAllowedInsightSourcePath,
  isInsightContentHash,
  normalizeInsightSourcePath,
} from "./hash";
import { presentInsightForAudience, publicInsightDescription } from "./payload";
import {
  INSIGHTS_PRO_BODY_SOURCE_ENV,
  resolveProBodySource,
} from "./pro-body-source";
import {
  INSIGHT_PUBLISH_REGISTRY,
  isLegacyGrandfatheredSlug,
} from "./registry";
import {
  INSIGHT_PUBLISH_STATES,
  INSIGHTS_PUBLISH_TZ,
  LEGACY_GRANDFATHER_STATUS,
  type InsightAudience,
  type InsightHideReason,
  type InsightPublishContext,
  type InsightPublishRecord,
  type InsightPublishState,
  type InsightReaderView,
} from "./types";

const STATE_SET = new Set<string>(INSIGHT_PUBLISH_STATES);
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isInsightPublishState(
  value: unknown,
): value is InsightPublishState {
  return typeof value === "string" && STATE_SET.has(value);
}

export function getDefaultPublishContext(now?: Date): InsightPublishContext {
  return {
    articles: [...DOCTRINE, ...DESK_NOTES],
    records: INSIGHT_PUBLISH_REGISTRY,
    now,
  };
}

function fromAmericaNewYork(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  ms: number,
): Date | null {
  const utcGuess = Date.UTC(year, month - 1, day, hour, minute, second, ms);
  if (!Number.isFinite(utcGuess)) return null;
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone: INSIGHTS_PUBLISH_TZ,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const asUtcFromNyParts = (instant: number): number => {
    const map: Record<string, string> = {};
    for (const part of dtf.formatToParts(new Date(instant))) {
      if (part.type !== "literal") map[part.type] = part.value;
    }
    const hour = map.hour === "24" ? 0 : Number(map.hour);
    return Date.UTC(
      Number(map.year),
      Number(map.month) - 1,
      Number(map.day),
      hour,
      Number(map.minute),
      Number(map.second),
    );
  };
  const offset = asUtcFromNyParts(utcGuess) - utcGuess;
  const corrected = utcGuess - offset;
  const offset2 = asUtcFromNyParts(corrected) - corrected;
  return new Date(utcGuess - offset2);
}

function parseBoundaryInstant(
  raw: string,
  boundary: "start" | "end",
): Date | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const dateOnly = DATE_ONLY.exec(trimmed);
  if (dateOnly) {
    const year = Number(dateOnly[1]);
    const month = Number(dateOnly[2]);
    const day = Number(dateOnly[3]);
    const at =
      boundary === "end"
        ? fromAmericaNewYork(year, month, day, 23, 59, 59, 999)
        : fromAmericaNewYork(year, month, day, 0, 0, 0, 0);
    return at;
  }
  const parsed = Date.parse(trimmed);
  if (!Number.isFinite(parsed)) return null;
  return new Date(parsed);
}

function timestampOrInvalid(
  raw: string | null | undefined,
  boundary: "start" | "end",
): { ok: true; at: Date | null } | { ok: false } {
  if (raw == null) return { ok: true, at: null };
  if (typeof raw !== "string") return { ok: false };
  if (raw.trim() === "") return { ok: false };
  const at = parseBoundaryInstant(raw, boundary);
  if (!at) return { ok: false };
  return { ok: true, at };
}

function hide(slug: string, reason: InsightHideReason): InsightReaderView {
  return { ok: false, slug, reason };
}

function readSource(
  path: string,
  ctx: InsightPublishContext | undefined,
): Buffer | null {
  const reader = ctx?.readSourceBytes ?? defaultReadSourceBytes;
  return reader(path);
}

function clearanceOk(
  article: InsightArticle,
  record: InsightPublishRecord,
  ctx: InsightPublishContext | undefined,
): InsightHideReason | null {
  if (record.slug !== article.slug) return "invalid_clearance";

  if (record.legacy?.status === LEGACY_GRANDFATHER_STATUS) {
    if (record.attestationPath) return "invalid_clearance";
    if (record.sourceMdPath) return "invalid_clearance";
    if (!isLegacyGrandfatheredSlug(record.slug)) return "invalid_clearance";
    if (!isInsightContentHash(record.legacy.contentHash)) {
      return "invalid_clearance";
    }
    const live = hashRenderedCatalog(article, record);
    if (live !== record.legacy.contentHash) {
      return "clearance_hash_mismatch";
    }
    return null;
  }

  const attestationPath = record.attestationPath;
  const sourceMdPath = record.sourceMdPath;
  if (!attestationPath || !sourceMdPath) return "missing_clearance";
  if (
    !isAllowedInsightSourcePath(attestationPath) ||
    !isAllowedInsightSourcePath(sourceMdPath)
  ) {
    return "invalid_clearance";
  }
  if (!normalizeInsightSourcePath(attestationPath).endsWith(".json")) {
    return "invalid_clearance";
  }
  if (!normalizeInsightSourcePath(sourceMdPath).endsWith(".md")) {
    return "invalid_clearance";
  }

  const attestation = loadClearanceAttestation(attestationPath, ctx);
  if (!attestation) return "invalid_clearance";
  if (attestation.slug !== record.slug) return "invalid_clearance";

  if (
    isFixtureAttestation(attestation, { attestationPath, sourceMdPath }) &&
    !shouldHonorFixtureClearances(ctx)
  ) {
    return "invalid_clearance";
  }

  if (!isRileyClearVerdict(attestation)) return "invalid_clearance";

  const clearedAt = timestampOrInvalid(attestation.clearedAt, "start");
  if (!clearedAt.ok || !clearedAt.at) return "invalid_clearance";

  const liveCatalog = hashRenderedCatalog(article, record);
  if (liveCatalog !== attestation.catalogSha256) {
    return "clearance_hash_mismatch";
  }

  const sourceBytes = readSource(sourceMdPath, ctx);
  if (!sourceBytes) return "clearance_hash_mismatch";
  if (hashUtf8Bytes(sourceBytes) !== attestation.sourceMdSha256) {
    return "clearance_hash_mismatch";
  }

  return null;
}

function effectiveState(args: {
  record: InsightPublishRecord;
  now: Date;
}):
  | { ok: true; state: InsightPublishState; needsReview: boolean }
  | { ok: false; reason: InsightHideReason } {
  const { record, now } = args;
  if (record.state == null) return { ok: false, reason: "missing_state" };
  if (!isInsightPublishState(record.state)) {
    return { ok: false, reason: "unknown_state" };
  }

  const publishAt = timestampOrInvalid(record.publishAt, "start");
  const expiresAt = timestampOrInvalid(record.expiresAt, "end");
  const reviewBy = timestampOrInvalid(record.reviewBy, "end");
  if (!publishAt.ok || !expiresAt.ok || !reviewBy.ok) {
    return { ok: false, reason: "invalid_timestamp" };
  }

  const pastExpiry =
    (expiresAt.at != null && now.getTime() > expiresAt.at.getTime()) ||
    (reviewBy.at != null && now.getTime() > reviewBy.at.getTime());

  switch (record.state) {
    case "draft":
      return { ok: false, reason: "draft" };
    case "fact_gate_cleared":
      return { ok: false, reason: "fact_gate_cleared" };
    case "withdrawn":
      return { ok: false, reason: "withdrawn" };
    case "expired":
      return { ok: true, state: "expired", needsReview: pastExpiry };
    case "scheduled": {
      if (!publishAt.at) return { ok: false, reason: "invalid_timestamp" };
      if (now.getTime() < publishAt.at.getTime()) {
        return { ok: false, reason: "scheduled" };
      }
      if (pastExpiry) {
        return { ok: true, state: "expired", needsReview: true };
      }
      return { ok: true, state: "published", needsReview: false };
    }
    case "published": {
      if (pastExpiry) {
        return { ok: true, state: "expired", needsReview: true };
      }
      return { ok: true, state: "published", needsReview: false };
    }
    default:
      return { ok: false, reason: "unknown_state" };
  }
}

export function evaluateInsightForReaders(
  slug: string,
  audience: InsightAudience,
  ctx?: InsightPublishContext,
): InsightReaderView {
  const context = ctx ?? getDefaultPublishContext();
  const now = context.now ?? new Date();
  const article = context.articles.find((a) => a.slug === slug);
  if (!article) return hide(slug, "missing_article");

  const record = context.records[slug];
  if (!record) return hide(slug, "missing_record");

  const stateResult = effectiveState({ record, now });
  if (!stateResult.ok) return hide(slug, stateResult.reason);

  const clearance = clearanceOk(article, record, context);
  if (clearance) return hide(slug, clearance);

  const visibility: "current" | "archived" =
    stateResult.state === "expired" ? "archived" : "current";
  // Hash/CLEAR already ran against the full catalog article. Strip or
  // attach the *served* Pro body only after that binding holds.
  const source = resolveProBodySource(
    context.proBodySource ?? process.env[INSIGHTS_PRO_BODY_SOURCE_ENV],
    process.env.NODE_ENV,
  );
  const served = source.apply(article);
  const presented = presentInsightForAudience(served, audience);
  const bodyWithheld = article.tier === "pro" && !source.servesProBodies();

  return {
    ok: true,
    slug,
    visibility,
    needsReview: stateResult.needsReview,
    article: presented.article,
    record,
    bodyRedacted: presented.bodyRedacted,
    bodyWithheld,
  };
}

export function listReadableInsights(
  audience: InsightAudience,
  kind: InsightArticle["kind"] | "all",
  ctx?: InsightPublishContext,
): { current: InsightReaderView[]; archived: InsightReaderView[] } {
  const context = ctx ?? getDefaultPublishContext();
  const current: InsightReaderView[] = [];
  const archived: InsightReaderView[] = [];
  for (const article of context.articles) {
    if (kind !== "all" && article.kind !== kind) continue;
    const view = evaluateInsightForReaders(article.slug, audience, context);
    if (!view.ok) continue;
    if (view.visibility === "archived") archived.push(view);
    else current.push(view);
  }
  const byDate = (a: InsightReaderView, b: InsightReaderView) => {
    if (!a.ok || !b.ok) return 0;
    return a.article.updatedAt < b.article.updatedAt
      ? 1
      : a.article.updatedAt > b.article.updatedAt
        ? -1
        : 0;
  };
  current.sort(byDate);
  archived.sort(byDate);
  return { current, archived };
}

export function listPublicSitemapInsightEntries(
  now?: Date,
): Array<{ path: string; lastModified: string; tier: InsightArticle["tier"] }> {
  const ctx = getDefaultPublishContext(now);
  const { current } = listReadableInsights("anonymous", "all", ctx);
  const entries: Array<{
    path: string;
    lastModified: string;
    tier: InsightArticle["tier"];
  }> = [];
  for (const view of current) {
    if (!view.ok) continue;
    if (view.article.tier === "pro") continue;
    const path =
      view.article.kind === "doctrine"
        ? `/insights/doctrine/${view.article.slug}`
        : `/insights/notes/${view.article.slug}`;
    entries.push({
      path,
      lastModified: view.article.updatedAt,
      tier: view.article.tier,
    });
  }
  return entries;
}

export function listSearchableInsightDocuments(
  audience: InsightAudience,
  ctx?: InsightPublishContext,
): Array<Record<string, unknown>> {
  const { current } = listReadableInsights(audience, "all", ctx);
  const docs: Array<Record<string, unknown>> = [];
  for (const view of current) {
    if (!view.ok) continue;
    if (view.article.tier === "pro" && !canReadProInsightBody(audience)) {
      continue;
    }
    if (view.article.tier === "pro" && audience !== "pro") continue;
    const includeBody =
      !view.bodyWithheld &&
      !view.bodyRedacted &&
      (view.article.tier === "free" || canReadProInsightBody(audience));
    docs.push({
      slug: view.article.slug,
      kind: view.article.kind,
      title: view.article.title,
      description: publicInsightDescription(view.article),
      bottomLine: includeBody ? view.article.bottomLine : null,
      path:
        view.article.kind === "doctrine"
          ? `/insights/doctrine/${view.article.slug}`
          : `/insights/notes/${view.article.slug}`,
      ...(includeBody && view.article.tier === "free"
        ? {
            keyPoints: view.article.keyPoints,
            sections: view.article.sections,
            whatToDo: view.article.whatToDo,
          }
        : {}),
    });
  }
  return docs;
}

export function insightHref(article: InsightArticle): string {
  return article.kind === "doctrine"
    ? `/insights/doctrine/${article.slug}`
    : `/insights/notes/${article.slug}`;
}
