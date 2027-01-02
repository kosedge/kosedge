/**
 * Shared NFL news fetch — ESPN JSON + public RSS feeds (ESPN, RotoWire, PFT).
 * Kept separate from Camp Desk so Injuries and News do not pull camp
 * filesystem tracing into their functions.
 */
import "server-only";
import {
  MAX_NEWS_BYTES,
  readResponseTextLimited,
  safeHttpUrl,
} from "@/lib/public-feed-safety";

export type EspnNflNewsItem = {
  id: string;
  headline: string;
  description: string;
  published: string | null;
  href: string;
  source:
    | "espn-news"
    | "rotowire-rss"
    | "rotoworld-rss"
    | "vsin-rss"
    | "pft-rss"
    | "kosedge-desk";
};

export type LiveNflNewsItem = EspnNflNewsItem & {
  sourceLabel: string;
};

export type LiveNflNewsResult = {
  items: LiveNflNewsItem[];
  asOf: string | null;
  sources: string[];
  unavailableSources?: string[];
  unavailable: boolean;
  error?: string;
};

/** Third-party RSS stays off until publication permission or legal clearance. */
export function isNflLiveNewsWireEnabled(): boolean {
  return process.env.NFL_LIVE_NEWS_WIRE_ENABLED === "true";
}

const BETTING_HEADLINE =
  /\b(best bets?|picks?|predictions?|odds|betting|bet)\b/i;

export function isBettingHeadline(headline: string): boolean {
  return BETTING_HEADLINE.test(headline);
}

const ESPN_NFL_RSS = "https://www.espn.com/espn/rss/nfl/news";
const ROTOWIRE_NFL_RSS = "https://www.rotowire.com/rss/news.php?sport=NFL";
const PFT_NFL_RSS = "https://www.nbcsports.com/nfl/profootballtalk.rss";
const ESPN_WEB = "https://www.espn.com";

const RSS_FEED_BY_SOURCE: Partial<Record<EspnNflNewsItem["source"], string>> = {
  "espn-news": ESPN_NFL_RSS,
  "rotowire-rss": ROTOWIRE_NFL_RSS,
  "pft-rss": PFT_NFL_RSS,
};

const CAMP_KEYWORDS = [
  "training camp",
  "camp:",
  "hold-in",
  "holdin",
  "holdout",
  "preseason",
  "roster",
  "practice",
  "depth chart",
  "cutdown",
  "injury",
  "contract",
];

const INJURY_KEYWORDS = [
  "injury",
  "injured",
  "acl",
  "mcl",
  "pcl",
  "achilles",
  "concussion",
  "hamstring",
  "quad",
  "ankle",
  "knee",
  "shoulder",
  "foot",
  "wrist",
  "dnp",
  "did not practice",
  "limited",
  "questionable",
  "doubtful",
  "out for",
  "carted",
  "surgery",
  "rehab",
  "return timeline",
];

function decodeXmlEntities(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .trim();
}

export function parseRssFeedItems(
  xml: string,
  source: EspnNflNewsItem["source"],
  sourceLabel: string,
  limit = 20,
  feedUrl?: string,
): LiveNflNewsItem[] {
  const items: LiveNflNewsItem[] = [];
  const itemPattern = /<item\b[\s\S]*?<\/item>/gi;
  let match: RegExpExecArray | null;
  while ((match = itemPattern.exec(xml)) !== null) {
    const block = match[0];
    const headline = decodeXmlEntities(
      block.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? "",
    );
    const href = safeHttpUrl(
      decodeXmlEntities(block.match(/<link>([\s\S]*?)<\/link>/i)?.[1] ?? ""),
      feedUrl ?? RSS_FEED_BY_SOURCE[source],
    );
    const rawDesc = decodeXmlEntities(
      block.match(/<description>([\s\S]*?)<\/description>/i)?.[1] ?? "",
    );
    const description = rawDesc
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const pubDateRaw = decodeXmlEntities(
      block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] ?? "",
    );
    if (!headline || !href || isBettingHeadline(headline)) continue;
    items.push({
      id: `${source}-${items.length}-${href}`,
      headline,
      description,
      published: pubDateRaw || null,
      href,
      source,
      sourceLabel,
    });
    if (items.length >= limit) break;
  }
  return items;
}

async function fetchRssFeed(
  url: string,
  source: EspnNflNewsItem["source"],
  sourceLabel: string,
  limit: number,
): Promise<LiveNflNewsItem[]> {
  if (!isNflLiveNewsWireEnabled()) return [];
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, {
      cache: "no-store",
      signal: controller.signal,
      headers: {
        accept:
          "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
        "user-agent":
          "Mozilla/5.0 (compatible; KosEdge/1.0; +https://kosedge.com)",
      },
    });
    if (!response.ok) return [];
    const xml = await readResponseTextLimited(
      response,
      controller,
      MAX_NEWS_BYTES,
    );
    return parseRssFeedItems(xml, source, sourceLabel, limit, url);
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

function isCampRelevant(headline: string, description: string): boolean {
  const blob = `${headline} ${description}`.toLowerCase();
  return CAMP_KEYWORDS.some((kw) => blob.includes(kw));
}

function isInjuryRelevant(headline: string, description: string): boolean {
  const blob = `${headline} ${description}`.toLowerCase();
  return INJURY_KEYWORDS.some((kw) => blob.includes(kw));
}

export function espnItemIsCampRelevant(item: EspnNflNewsItem): boolean {
  return isCampRelevant(item.headline, item.description);
}

export function espnItemIsInjuryRelevant(item: EspnNflNewsItem): boolean {
  return isInjuryRelevant(item.headline, item.description);
}

export async function fetchEspnNflArticles(
  limit = 50,
): Promise<EspnNflNewsItem[]> {
  const url = `https://site.api.espn.com/apis/site/v2/sports/football/nfl/news?limit=${limit}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch(url, {
      next: { revalidate: 1800 },
      signal: controller.signal,
      headers: { accept: "application/json" },
    });
    if (response.ok) {
      const body = await readResponseTextLimited(
        response,
        controller,
        MAX_NEWS_BYTES,
      );
      const payload = JSON.parse(body) as {
        articles?: Array<{
          id?: number | string;
          headline?: string;
          description?: string;
          published?: string;
          links?: { web?: { href?: string } };
        }>;
      };
      const items: EspnNflNewsItem[] = [];
      for (const article of payload.articles ?? []) {
        const headline = (article.headline ?? "").trim();
        const description = (article.description ?? "").trim();
        const href = safeHttpUrl(article.links?.web?.href, ESPN_WEB);
        if (!headline || !href) continue;
        items.push({
          id: String(article.id ?? href),
          headline,
          description,
          published: article.published ?? null,
          href,
          source: "espn-news",
        });
      }
      if (items.length > 0) return items;
    }
  } catch {
    // Fall through to ESPN RSS
  } finally {
    clearTimeout(timeout);
  }

  // Fallback to ESPN public NFL RSS (reliable when site.api.espn.com returns 403).
  const rssItems = await fetchRssFeed(ESPN_NFL_RSS, "espn-news", "ESPN", limit);
  return rssItems.map((item) => ({
    id: item.id,
    headline: item.headline,
    description: item.description,
    published: item.published,
    href: item.href,
    source: "espn-news",
  }));
}

export async function fetchEspnCampNews(
  limit = 12,
): Promise<EspnNflNewsItem[]> {
  const articles = await fetchEspnNflArticles(50);
  return articles
    .filter((item) => isCampRelevant(item.headline, item.description))
    .slice(0, limit);
}

export async function fetchEspnInjuryNews(
  limit = 10,
): Promise<EspnNflNewsItem[]> {
  const articles = await fetchEspnNflArticles(50);
  return articles
    .filter((item) => isInjuryRelevant(item.headline, item.description))
    .slice(0, limit);
}

function normalizeHeadlineKey(headline: string): string {
  return headline
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function parsePublishedMs(published: string | null): number {
  if (!published) return 0;
  const ts = Date.parse(published);
  return Number.isFinite(ts) ? ts : 0;
}

export async function fetchLiveNflNews(limit = 20): Promise<LiveNflNewsResult> {
  if (!isNflLiveNewsWireEnabled()) {
    return {
      items: [],
      asOf: null,
      sources: [],
      unavailable: true,
      error: "Live NFL news is temporarily unavailable.",
    };
  }
  const perSourceLimit = Math.max(10, Math.min(limit, 25));
  const [espn, rotowire, pft] = await Promise.all([
    fetchRssFeed(ESPN_NFL_RSS, "espn-news", "ESPN", perSourceLimit),
    fetchRssFeed(ROTOWIRE_NFL_RSS, "rotowire-rss", "RotoWire", perSourceLimit),
    fetchRssFeed(PFT_NFL_RSS, "pft-rss", "ProFootballTalk", perSourceLimit),
  ]);

  const unavailableSources: string[] = [];
  if (espn.length === 0) unavailableSources.push("ESPN");
  if (rotowire.length === 0) unavailableSources.push("RotoWire");
  if (pft.length === 0) unavailableSources.push("ProFootballTalk");

  const combined = [...espn, ...rotowire, ...pft];
  if (combined.length === 0) {
    return {
      items: [],
      asOf: null,
      sources: [],
      unavailableSources,
      unavailable: true,
      error: "Live NFL news is temporarily unavailable.",
    };
  }

  combined.sort(
    (a, b) => parsePublishedMs(b.published) - parsePublishedMs(a.published),
  );

  const seen = new Set<string>();
  const deduped: LiveNflNewsItem[] = [];
  const sourcesSet = new Set<string>();

  for (const item of combined) {
    const key = normalizeHeadlineKey(item.headline);
    if (!key || seen.has(key) || isBettingHeadline(item.headline)) continue;
    seen.add(key);
    deduped.push({ ...item, description: "" });
    sourcesSet.add(item.sourceLabel);
    if (deduped.length >= limit) break;
  }

  const newestMs = deduped.reduce(
    (max, item) => Math.max(max, parsePublishedMs(item.published)),
    0,
  );
  const asOf = newestMs > 0 ? new Date(newestMs).toISOString() : null;

  return {
    items: deduped,
    asOf,
    sources: [...sourcesSet],
    unavailableSources,
    unavailable: false,
  };
}
