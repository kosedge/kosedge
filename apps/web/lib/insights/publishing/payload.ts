import type { InsightArticle } from "@/lib/insights/types";
import { canReadProInsightBody } from "./audience";
import type { InsightAudience, InsightReaderView } from "./types";

const BODY_KEYS = ["keyPoints", "sections", "whatToDo"] as const;

/**
 * Strip Pro body fields so they never appear in a served payload.
 * Title and teaser may remain. `bottomLine` is article content and
 * is cleared here — after CLEAR / catalog hashing.
 */
export function redactInsightBody(article: InsightArticle): InsightArticle {
  return {
    ...article,
    bottomLine: "",
    keyPoints: [],
    sections: [],
    whatToDo: [],
  };
}

/** Listing cards never need bodies — keeps them out of RSC payloads. */
export function toInsightListItem(article: InsightArticle): InsightArticle {
  return {
    ...article,
    keyPoints: [],
    sections: [],
    whatToDo: [],
    bottomLine: article.tier === "pro" ? "" : article.bottomLine,
  };
}

/**
 * Hub / dashboard summary. Pro `bottomLine` is article content and
 * must not appear here — teaser only for Pro rows.
 */
export function featuredInsightSummary(article: InsightArticle): string {
  if (article.tier === "pro") return article.teaser ?? "";
  return article.bottomLine;
}

export function presentInsightForAudience(
  article: InsightArticle,
  audience: InsightAudience,
): { article: InsightArticle; bodyRedacted: boolean } {
  if (article.tier !== "pro") {
    return { article, bodyRedacted: false };
  }
  if (canReadProInsightBody(audience)) {
    return { article, bodyRedacted: false };
  }
  return { article: redactInsightBody(article), bodyRedacted: true };
}

/** JSON-safe public document. Used by sitemap/search tests and metadata. */
export function publicInsightDocument(
  article: InsightArticle,
  audience: InsightAudience,
): Record<string, unknown> {
  const { article: presented, bodyRedacted } = presentInsightForAudience(
    article,
    audience,
  );
  const doc: Record<string, unknown> = {
    slug: presented.slug,
    kind: presented.kind,
    title: presented.title,
    updatedAt: presented.updatedAt,
    tier: presented.tier,
    sports: presented.sports ?? [],
    tags: presented.tags ?? [],
    teaser: presented.teaser ?? null,
  };
  if (!bodyRedacted && (presented.tier === "free" || audience === "pro")) {
    doc.bottomLine = presented.bottomLine;
  } else {
    doc.bottomLine = null;
  }
  if (!bodyRedacted && (presented.tier === "free" || audience === "pro")) {
    doc.keyPoints = presented.keyPoints;
    doc.sections = presented.sections;
    doc.whatToDo = presented.whatToDo;
  }
  return doc;
}

export function insightDocumentContainsBody(
  doc: Record<string, unknown>,
): boolean {
  return BODY_KEYS.some((key) => {
    const value = doc[key];
    if (Array.isArray(value) && value.length > 0) return true;
    return false;
  });
}

export function publicInsightDescription(article: InsightArticle): string {
  if (article.tier === "pro") {
    return (
      article.teaser ?? "Pro desk note — full copy is for Kos Edge Pro members."
    );
  }
  return article.bottomLine;
}

/**
 * JSON payload a page or HTTP API may return. Callers must pass the
 * *served* article from evaluateInsightForReaders — never the raw catalog
 * — so Pro bodies withheld by ProBodySource cannot leak.
 */
export function insightApiDocument(
  view: InsightReaderView,
): Record<string, unknown> {
  if (!view.ok) {
    return { ok: false, slug: view.slug, reason: view.reason };
  }
  const includeBody = !view.bodyWithheld && !view.bodyRedacted;
  const doc: Record<string, unknown> = {
    ok: true,
    slug: view.article.slug,
    kind: view.article.kind,
    title: view.article.title,
    updatedAt: view.article.updatedAt,
    tier: view.article.tier,
    sports: view.article.sports ?? [],
    tags: view.article.tags ?? [],
    teaser: view.article.teaser ?? null,
    visibility: view.visibility,
    bodyRedacted: view.bodyRedacted,
    bodyWithheld: view.bodyWithheld,
    bottomLine: includeBody ? view.article.bottomLine : null,
  };
  if (includeBody) {
    doc.keyPoints = view.article.keyPoints;
    doc.sections = view.article.sections;
    doc.whatToDo = view.article.whatToDo;
  }
  return doc;
}
