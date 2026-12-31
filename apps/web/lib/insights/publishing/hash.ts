import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { InsightArticle } from "@/lib/insights/types";
import type { InsightFactGateSources } from "./types";

const HASH_HEX = /^[a-f0-9]{64}$/;

const ALLOWED_SOURCE_PREFIXES = [
  "content/writers/",
  "docs/writers/",
  "__tests__/lib/insights/fixtures/",
  "apps/web/__tests__/lib/insights/fixtures/",
] as const;

export function isInsightContentHash(value: unknown): value is string {
  return typeof value === "string" && HASH_HEX.test(value);
}

export function hashUtf8Bytes(bytes: Buffer | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * CLEAR binding: sha256 of the source .md bytes, plus Riley's gate-note
 * path and that note's sha256. Not a hash of catalog TypeScript fields.
 */
export function hashClearBinding(sources: InsightFactGateSources): string {
  return hashUtf8Bytes(
    `${sources.sourceMdSha256}\n${sources.gateNotePath}\n${sources.gateNoteSha256}\n`,
  );
}

export function normalizeInsightSourcePath(value: string): string {
  return value.replace(/\\/g, "/").replace(/^\.\//, "");
}

export function isAllowedInsightSourcePath(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const n = normalizeInsightSourcePath(value);
  if (!n.endsWith(".md")) return false;
  if (n.startsWith("/") || n.includes("..")) return false;
  const lower = n.toLowerCase();
  if (lower.startsWith("data/") || lower.includes("/data/")) return false;
  if (lower.startsWith("ops/") || lower.includes("/ops/")) return false;
  return ALLOWED_SOURCE_PREFIXES.some((prefix) => n.startsWith(prefix));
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
 * Catalog fingerprint only. Not a fact-gate CLEAR. Kept so tests can
 * detect accidental TS edits; CLEAR binds to filed .md bytes instead.
 */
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
  return hashUtf8Bytes(insightContentCanonicalJson(article));
}
