import { redactInsightBody } from "./payload";
import type { InsightArticle } from "@/lib/insights/types";

/**
 * Process env name that selects the Pro body source.
 * Missing, blank, or unknown values fail closed to `none`.
 * Do not put credentials in this variable.
 */
export const INSIGHTS_PRO_BODY_SOURCE_ENV = "INSIGHTS_PRO_BODY_SOURCE";

/**
 * Documented name only — a future private implementation would fetch
 * Pro bodies from this URL server-side. This repo must not store
 * credentials for it. The stub never reads the value and never
 * performs network I/O.
 */
export const INSIGHTS_PRO_BODY_PRIVATE_URL_ENV =
  "INSIGHTS_PRO_BODY_PRIVATE_URL";

export const PRO_BODY_SOURCE_IDS = ["none", "local-dev", "private"] as const;

export type ProBodySourceId = (typeof PRO_BODY_SOURCE_IDS)[number];

/**
 * Explicit inventory of Pro Insights slugs that already exist in this
 * public repo (TypeScript catalog; some may later appear under content/).
 * The git-leak guard warns on these by default and fails on any *new*
 * Pro body in content/, the TS catalog, the publish registry, or a
 * file a Pro registry record links to.
 */
export const CURRENT_PRO_INSIGHT_SLUGS = [
  "mlb-injury-reprice-logic",
  "nba-process-note-thin-slate",
  "cbb-market-vs-power",
] as const;

export type CurrentProInsightSlug = (typeof CURRENT_PRO_INSIGHT_SLUGS)[number];

const CURRENT_PRO_SLUG_SET = new Set<string>(CURRENT_PRO_INSIGHT_SLUGS);

export function isCurrentProInsightSlug(
  slug: string,
): slug is CurrentProInsightSlug {
  return CURRENT_PRO_SLUG_SET.has(slug);
}

export interface ProBodySource {
  readonly id: ProBodySourceId;
  /**
   * Return the article as it may be served to readers.
   * Must not throw on missing private config.
   * Must not perform network I/O (especially in tests).
   */
  apply(article: InsightArticle): InsightArticle;
  /** True when this source is allowed to attach a Pro body for serving. */
  servesProBodies(): boolean;
}

function withholdProBody(article: InsightArticle): InsightArticle {
  if (article.tier !== "pro") return article;
  const stripped = redactInsightBody(article);
  return { ...stripped, bottomLine: "" };
}

/** Production default. Title + teaser may list; the body is never served. */
export class NoneProBodySource implements ProBodySource {
  readonly id = "none" as const;
  apply(article: InsightArticle): InsightArticle {
    return withholdProBody(article);
  }
  servesProBodies(): boolean {
    return false;
  }
}

/**
 * Reads Pro bodies already loaded from the in-repo catalog (existing
 * content files). Allowed only when NODE_ENV !== "production".
 * Tests run with NODE_ENV === "test", so they may select this source.
 */
export class LocalDevProBodySource implements ProBodySource {
  readonly id = "local-dev" as const;
  apply(article: InsightArticle): InsightArticle {
    return article;
  }
  servesProBodies(): boolean {
    return true;
  }
}

/**
 * Stub for a future private store (private GitHub repo, Vercel Blob,
 * or a headless CMS) fetched server-side.
 *
 * Selecting `private` via INSIGHTS_PRO_BODY_SOURCE does **not** fetch.
 * A later PR would read INSIGHTS_PRO_BODY_PRIVATE_URL (name only here)
 * on the server. No credentials, no paid dependency, no network in tests.
 */
export class PrivateProBodySource implements ProBodySource {
  readonly id = "private" as const;
  apply(article: InsightArticle): InsightArticle {
    return withholdProBody(article);
  }
  servesProBodies(): boolean {
    return false;
  }
}

const NONE = new NoneProBodySource();
const LOCAL_DEV = new LocalDevProBodySource();
const PRIVATE = new PrivateProBodySource();

export function parseProBodySourceId(raw: unknown): ProBodySourceId {
  if (typeof raw !== "string") return "none";
  const value = raw.trim().toLowerCase();
  if (value === "" || value === "none") return "none";
  if (value === "local-dev") return "local-dev";
  if (value === "private") return "private";
  return "none";
}

/**
 * Fail closed:
 * - missing / blank / unknown → none
 * - local-dev in NODE_ENV === "production" → none
 * - private is the documented stub (no I/O); it does not serve bodies
 */
export function resolveProBodySourceId(
  raw: unknown,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): ProBodySourceId {
  const requested = parseProBodySourceId(raw);
  if (requested === "local-dev" && nodeEnv === "production") {
    return "none";
  }
  return requested;
}

export function proBodySourceForId(id: ProBodySourceId): ProBodySource {
  switch (id) {
    case "local-dev":
      return LOCAL_DEV;
    case "private":
      return PRIVATE;
    case "none":
    default:
      return NONE;
  }
}

export function resolveProBodySource(
  raw: unknown = process.env[INSIGHTS_PRO_BODY_SOURCE_ENV],
  nodeEnv: string | undefined = process.env.NODE_ENV,
): ProBodySource {
  return proBodySourceForId(resolveProBodySourceId(raw, nodeEnv));
}

export function proBodySourceFromEnv(): ProBodySource {
  return resolveProBodySource(
    process.env[INSIGHTS_PRO_BODY_SOURCE_ENV],
    process.env.NODE_ENV,
  );
}
