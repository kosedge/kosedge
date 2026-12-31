import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { InsightArticle, InsightTier } from "@/lib/insights/types";

const HASH_HEX = /^[a-f0-9]{64}$/;

const ALLOWED_PREFIXES = [
  "content/writers/",
  "content/insights/clearances/",
  "apps/web/content/insights/clearances/",
  "__tests__/lib/insights/fixtures/",
  "apps/web/__tests__/lib/insights/fixtures/",
] as const;

export type CatalogPublishFields = {
  expiresAt?: string | null;
  reviewBy?: string | null;
  publishAt?: string | null;
  tier?: InsightTier | null;
};

export function isInsightContentHash(value: unknown): value is string {
  return typeof value === "string" && HASH_HEX.test(value);
}

export function hashUtf8Bytes(bytes: Buffer | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function normalizeInsightSourcePath(value: string): string {
  return value.replace(/\\/g, "/").replace(/^\.\//, "");
}

export function isAllowedInsightSourcePath(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const n = normalizeInsightSourcePath(value);
  if (n.startsWith("/") || n.includes("..")) return false;
  const lower = n.toLowerCase();
  if (lower.startsWith("data/") || lower.includes("/data/")) return false;
  if (lower.startsWith("ops/") || lower.includes("/ops/")) return false;
  const allowedExt = n.endsWith(".md") || n.endsWith(".json");
  if (!allowedExt) return false;
  return ALLOWED_PREFIXES.some((prefix) => n.startsWith(prefix));
}

export function isFixtureClearancePath(value: string): boolean {
  const n = normalizeInsightSourcePath(value);
  return n.includes("__tests__/") || n.includes("/fixtures/");
}

export function defaultReadSourceBytes(
  repoRelativePath: string,
): Buffer | null {
  if (!isAllowedInsightSourcePath(repoRelativePath)) return null;
  const n = normalizeInsightSourcePath(repoRelativePath);
  const cwd = process.cwd();
  const candidates = [
    resolve(cwd, n),
    resolve(cwd, "..", n),
    resolve(cwd, "..", "..", n),
  ];
  for (const full of candidates) {
    try {
      return readFileSync(full);
    } catch {
      continue;
    }
  }
  return null;
}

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

/**
 * Canonical hash of every catalog field that affects rendering or
 * entitlement (tier/isPro, title, body, expiry). Any edit invalidates
 * LEGACY contentHash and CLEAR catalogSha256.
 */
export function insightContentCanonicalJson(
  article: InsightArticle,
  publish?: CatalogPublishFields,
): string {
  return JSON.stringify(
    canonicalize({
      slug: article.slug,
      kind: article.kind,
      title: article.title,
      updatedAt: article.updatedAt,
      tier: article.tier,
      isPro: article.tier === "pro",
      sports: article.sports ?? [],
      tags: article.tags ?? [],
      bottomLine: article.bottomLine,
      keyPoints: article.keyPoints,
      sections: article.sections,
      whatToDo: article.whatToDo,
      teaser: article.teaser ?? null,
      expiresAt: publish?.expiresAt ?? null,
      reviewBy: publish?.reviewBy ?? null,
      publishAt: publish?.publishAt ?? null,
      recordTier: publish?.tier ?? article.tier,
    }),
  );
}

export function hashRenderedCatalog(
  article: InsightArticle,
  publish?: CatalogPublishFields,
): string {
  return hashUtf8Bytes(insightContentCanonicalJson(article, publish));
}

/** @deprecated Prefer hashRenderedCatalog with publish expiry fields. */
export function hashInsightContent(article: InsightArticle): string {
  return hashRenderedCatalog(article);
}
