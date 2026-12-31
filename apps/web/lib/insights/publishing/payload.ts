import type { InsightArticle } from "@/lib/insights/types";
import { canReadProInsightBody } from "./audience";
import type { InsightAudience } from "./types";

const BODY_KEYS = ["keyPoints", "sections", "whatToDo"] as const;

/**
 * Strip Pro body fields so they never appear in a public / free / anonymous
 * payload. Title, teaser, and bottom line stay — those already render on the
 * locked teaser (existing UX).
 */
export function redactInsightBody(article: InsightArticle): InsightArticle {
  return {
    ...article,
    keyPoints: [],
    sections: [],
    whatToDo: [],
  };
}

/** Listing cards never need bodies — keeps them out of RSC payloads. */
export function toInsightListItem(article: InsightArticle): InsightArticle {
  return redactInsightBody(article);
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
  if (presented.tier === "free" || audience === "pro") {
    doc.bottomLine = presented.bottomLine;
  } else {
    // Locked Pro: teaser-level copy only. bottomLine stays on the page
    // component as existing teaser UX but is not exported to search/sitemap.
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
