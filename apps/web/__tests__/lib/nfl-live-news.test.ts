import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  fetchEspnNflArticles,
  fetchLiveNflNews,
  parseRssFeedItems,
} from "@/lib/nfl-espn-news";

const ESPN_RSS_XML = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
  <item>
    <title><![CDATA[Bills lock up AFC East heading into Week 17]]></title>
    <link>https://www.espn.com/nfl/story/1</link>
    <description><![CDATA[Buffalo clinched ahead of Sunday.]]></description>
    <pubDate>Fri, 1 Jan 2027 21:25:24 EST</pubDate>
  </item>
  <item>
    <title><![CDATA[49ers rule out McCaffrey &amp; Samuel]]></title>
    <link>https://www.espn.com/nfl/story/2</link>
    <description><![CDATA[Key skill players sit out Week 17.]]></description>
    <pubDate>Fri, 1 Jan 2027 20:00:00 EST</pubDate>
  </item>
</channel></rss>`;

const ROTOWIRE_RSS_XML = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
  <item>
    <title>Bills lock up AFC East heading into Week 17</title>
    <link>https://www.rotowire.com/nfl/news/1</link>
    <description>Duplicate headline test.</description>
    <pubDate>Fri, 1 Jan 2027 21:00:00 EST</pubDate>
  </item>
  <item>
    <title>Rhamondre Stevenson questionable for SNF</title>
    <link>https://www.rotowire.com/nfl/news/2</link>
    <description>Limited in Friday practice.</description>
    <pubDate>Fri, 1 Jan 2027 22:15:00 EST</pubDate>
  </item>
</channel></rss>`;

describe("nfl-espn-news live RSS & fallback", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.stubEnv("NFL_LIVE_NEWS_WIRE_ENABLED", "true");
  });
  afterAll(() => {
    vi.unstubAllEnvs();
  });

  it("parses RSS XML items and decodes CDATA and entities", () => {
    const items = parseRssFeedItems(ESPN_RSS_XML, "espn-news", "ESPN", 10);
    expect(items).toHaveLength(2);
    expect(items[1]?.headline).toBe("49ers rule out McCaffrey & Samuel");
  });

  it("falls back to ESPN RSS when site.api.espn.com returns 403", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("site.api.espn.com")) {
        return new Response("Access Denied", { status: 403 });
      }
      if (url.includes("espn.com/espn/rss/nfl/news")) {
        return new Response(ESPN_RSS_XML, { status: 200 });
      }
      return new Response("", { status: 404 });
    });

    const articles = await fetchEspnNflArticles(10);
    expect(articles).toHaveLength(2);
    expect(articles[0]?.headline).toContain("Bills lock up AFC East");
  });

  it("aggregates, deduplicates, sorts newest-first, and sets asOf", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("espn.com/espn/rss/nfl/news")) {
        return new Response(ESPN_RSS_XML, { status: 200 });
      }
      if (url.includes("rotowire.com")) {
        return new Response(ROTOWIRE_RSS_XML, { status: 200 });
      }
      return new Response("error", { status: 503 });
    });

    const result = await fetchLiveNflNews(10);
    expect(result.unavailable).toBe(false);
    expect(result.items).toHaveLength(3); // duplicate headline removed
    expect(result.items[0]?.headline).toBe(
      "Rhamondre Stevenson questionable for SNF",
    );
    expect(result.asOf).toBe("2027-01-02T03:15:00.000Z");
    expect(result.sources).toEqual(["RotoWire", "ESPN"]);
  });

  it("returns temporarily unavailable when all feeds fail", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));

    const result = await fetchLiveNflNews(10);
    expect(result.unavailable).toBe(true);
    expect(result.items).toEqual([]);
    expect(result.asOf).toBeNull();
    expect(result.error).toContain("temporarily unavailable");
  });
});
