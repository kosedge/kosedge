import { createHash } from "node:crypto";
import type { InsightArticle } from "@/lib/insights/types";

const HASH_HEX = /^[a-f0-9]{64}$/;

function canonicalize(value: unknown): unknown {
  if (value === undefined) return null;
  if (typeof value === "number" && !Number.isFinite(value)) return null;
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value !== null && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(obj).sort()) {
      out[key] = canonicalize(obj[key]);
    }
    return out;
  }
  return value;
}

/** Editorial fields whose edit must invalidate a fact-gate CLEAR. */
export function insightContentCanonicalJson(article: InsightArticle): string {
  return JSON.stringify(
    canonicalize({
      slug: article.slug,
      kind: article.kind,
      title: article.title,
      updatedAt: article.updatedAt,
      tier: article.tier,
      sports: article.sports ?? [],
      tags: article.tags ?? [],
      bottomLine: article.bottomLine,
      keyPoints: article.keyPoints,
      sections: article.sections,
      whatToDo: article.whatToDo,
      teaser: article.teaser ?? null,
    }),
  );
}

export function hashInsightContent(article: InsightArticle): string {
  return createHash("sha256")
    .update(insightContentCanonicalJson(article), "utf8")
    .digest("hex");
}

export function isInsightContentHash(value: unknown): value is string {
  return typeof value === "string" && HASH_HEX.test(value);
}
