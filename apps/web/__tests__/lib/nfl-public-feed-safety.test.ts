// @vitest-environment node
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { GET as getNews } from "@/app/api/nfl/public-news/route";
import { GET as getRosters } from "@/app/api/nfl/public-rosters/route";
import {
  fetchEspnInjuryNews,
  fetchEspnNflArticles,
  fetchLiveNflNews,
  parseRssFeedItems,
} from "@/lib/nfl-espn-news";
import { fetchInjuryNewsFeed } from "@/lib/nfl-injury-news";
import {
  clearNflPublicIntelCache,
  fetchNflPublicInjuries,
  fetchNflPublicRosters,
} from "@/lib/nfl-public-intel";
import { NFL_TEAM_DIRECTORY } from "@/lib/nfl-team-intel";
import {
  MAX_CSV_BYTES,
  MAX_NEWS_BYTES,
  readResponseTextLimited,
  safeHttpUrl,
} from "@/lib/public-feed-safety";

const UNSAFE = [
  "javascript:alert(1)",
  "JaVaScRiPt:alert(1)",
  "data:text/html,<script>alert(1)<\/script>",
  "vbscript:msgbox(1)",
  "file:///etc/passwd",
  "java\nscript:alert(1)",
];

function rss(links: string[]): string {
  const items = links
    .map(
      (link, i) =>
        "<item><title>Injury headline " +
        i +
        "</title><link><![CDATA[" +
        link +
        "]]></link></item>",
    )
    .join("");
  return "<rss><channel>" + items + "</channel></rss>";
}

const ROSTER_CSV = [
  "season,team,position,depth_chart_position,jersey_number,status,full_name,gsis_id,week",
  "2026,BUF,QB,QB,17,ACT,Josh Allen,1,17",
  "2026,LAR,QB,QB,9,ACT,Matthew Stafford,2,17",
  "2026,SEA,WR,WR,11,,No Status,3,17",
  "2026,SEA,WR,WR,12,RES,Reserve Player,4,17",
].join("\n");

function mockRosterFetch() {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = String(input);
    if (url.includes("roster_")) return new Response(ROSTER_CSV);
    return new Response("", { status: 404 });
  });
}

function oversized(size: number) {
  const state = { cancelled: false };
  let sent = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (sent >= size) {
        controller.close();
        return;
      }
      const n = Math.min(256 * 1024, size - sent);
      sent += n;
      controller.enqueue(new Uint8Array(n).fill(97));
    },
    cancel() {
      state.cancelled = true;
    },
  });
  return { response: new Response(stream), state };
}

describe("public NFL feed safety", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    clearNflPublicIntelCache();
    vi.stubEnv("NFL_LIVE_NEWS_WIRE_ENABLED", "true");
  });
  afterAll(() => {
    vi.unstubAllEnvs();
  });

  it("keeps only http and https links", () => {
    expect(safeHttpUrl("https://www.espn.com/nfl")).toBe(
      "https://www.espn.com/nfl",
    );
    expect(safeHttpUrl(" HTTP://example.com/a ")).toBe("http://example.com/a");
    for (const link of UNSAFE) {
      expect(safeHttpUrl(link)).toBeNull();
      expect(safeHttpUrl(link, "https://www.espn.com/espn/rss")).toBeNull();
    }
    expect(safeHttpUrl("")).toBeNull();
    expect(safeHttpUrl(undefined)).toBeNull();
  });

  it("rejects protocol-relative and backslash-prefixed links", () => {
    const feed = "https://www.espn.com/espn/rss";
    const links = [
      "//evil.com/x",
      "//www.espn.com/nfl",
      String.raw`\\evil.com/x`,
      String.raw`/\evil.com/x`,
      String.raw`\/evil.com/x`,
      "   //evil.com/x",
    ];
    for (const link of links) {
      expect(safeHttpUrl(link), link).toBeNull();
      expect(safeHttpUrl(link, feed), link).toBeNull();
    }
    expect(safeHttpUrl("/nfl/news/1", feed)).toBe(
      "https://www.espn.com/nfl/news/1",
    );
    expect(safeHttpUrl("https://www.espn.com/nfl", feed)).toBe(
      "https://www.espn.com/nfl",
    );
  });

  it("resolves relative links against the feed origin or drops them", () => {
    const feed = "https://www.rotowire.com/rss/news.php?sport=NFL";
    expect(safeHttpUrl("/nfl/news/1")).toBeNull();
    expect(safeHttpUrl("/nfl/news/1", feed)).toBe(
      "https://www.rotowire.com/nfl/news/1",
    );
    expect(safeHttpUrl("nfl/news/2", feed)).toBe(
      "https://www.rotowire.com/nfl/news/2",
    );
    expect(safeHttpUrl("/a", "not a url")).toBeNull();
  });

  it("drops unsafe RSS links and resolves relative RSS links", async () => {
    const xml = rss([
      ...UNSAFE,
      "https://example.com/secure",
      "http://example.com/plain",
      "/nfl/relative",
    ]);
    const expected = [
      "https://example.com/secure",
      "http://example.com/plain",
      "https://www.rotowire.com/nfl/relative",
    ];
    expect(
      parseRssFeedItems(xml, "rotowire-rss", "RotoWire", 50).map(
        (item) => item.href,
      ),
    ).toEqual(expected);
    expect(
      parseRssFeedItems(rss(["/nfl/relative"]), "kosedge-desk", "Desk"),
    ).toEqual([]);

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) =>
      String(input).includes("rotowire.com")
        ? new Response(xml)
        : new Response("", { status: 503 }),
    );
    const live = await fetchLiveNflNews(20);
    expect(live.items.map((item) => item.href)).toEqual(expected);

    const response = await getNews(
      new Request("https://kosedge.com/api/nfl/public-news?limit=20"),
    );
    const body = await response.json();
    expect(body.items.map((item: { href: string }) => item.href)).toEqual(
      expected,
    );
  });

  it("drops unsafe ESPN JSON links for news and injuries", async () => {
    const articles = [...UNSAFE, "https://www.espn.com/nfl/ok", "/nfl/rel"].map(
      (href, i) => ({
        id: i,
        headline: "Player injury update " + i,
        description: "Injury report",
        links: { web: { href } },
      }),
    );
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) =>
      String(input).includes("site.api.espn.com")
        ? Response.json({ articles })
        : new Response("", { status: 503 }),
    );
    const expected = [
      "https://www.espn.com/nfl/ok",
      "https://www.espn.com/nfl/rel",
    ];
    expect((await fetchEspnNflArticles()).map((item) => item.href)).toEqual(
      expected,
    );
    expect((await fetchEspnInjuryNews()).map((item) => item.href)).toEqual(
      expected,
    );
  });

  it("filters unsafe links from other injury RSS feeds", async () => {
    vi.stubEnv("NFL_THIRD_PARTY_INJURY_NEWS_ENABLED", "true");
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) =>
      String(input).includes("vsin.com")
        ? new Response(rss([...UNSAFE, "/nfl/vsin", "https://vsin.com/ok"]))
        : new Response("", { status: 503 }),
    );
    const items = await fetchInjuryNewsFeed(20);
    expect(items.map((item) => item.href).sort()).toEqual([
      "https://vsin.com/nfl/vsin",
      "https://vsin.com/ok",
    ]);
  });

  it("exposes null role confidence on public fallback rosters", async () => {
    mockRosterFetch();
    const result = await fetchNflPublicRosters({ season: 2026 });
    expect(result.rows).toHaveLength(2);
    for (const row of result.rows) expect(row.role_confidence).toBeNull();
    expect(result.rows.find((row) => row.team === "LAR")?.status).toBe("ACT");

    const response = await getRosters(
      new Request("https://kosedge.com/api/nfl/public-rosters?team=LAR"),
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.rows).toHaveLength(1);
    expect(body.rows[0].role_confidence).toBeNull();
    expect(body.rows[0].status).toBe("ACT");
  });

  it("accepts all 32 NFL teams and known aliases", async () => {
    expect(NFL_TEAM_DIRECTORY).toHaveLength(32);
    mockRosterFetch();
    for (const team of [
      ...NFL_TEAM_DIRECTORY.map((entry) => entry.code),
      " buf ",
      "LA",
      "WSH",
    ]) {
      const response = await getRosters(
        new Request(
          "https://kosedge.com/api/nfl/public-rosters?team=" +
            encodeURIComponent(team),
        ),
      );
      expect(response.status, team).not.toBe(400);
    }
    const alias = await getRosters(
      new Request("https://kosedge.com/api/nfl/public-rosters?team=la"),
    );
    expect(alias.status).toBe(200);
    expect((await alias.json()).team).toBe("LAR");
  });

  it("returns 400 for unknown teams and unsupported query parameters", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");
    for (const team of ["XYZ", "", "constructor", "__proto__", "BUF,LAR"]) {
      const response = await getRosters(
        new Request(
          "https://kosedge.com/api/nfl/public-rosters?team=" +
            encodeURIComponent(team),
        ),
      );
      expect(response.status, team).toBe(400);
    }
    const rosterUnknown = await getRosters(
      new Request(
        "https://kosedge.com/api/nfl/public-rosters?team=BUF&cachebust=1",
      ),
    );
    const newsUnknown = await getNews(
      new Request("https://kosedge.com/api/nfl/public-news?limit=5&team=BUF"),
    );
    expect(rosterUnknown.status).toBe(400);
    expect(newsUnknown.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();

    mockRosterFetch();
    const ok = await getRosters(
      new Request(
        "https://kosedge.com/api/nfl/public-rosters?season=2026&limit=1",
      ),
    );
    expect(ok.status).toBe(200);
    expect((await ok.json()).rows).toHaveLength(1);
  });

  it("reads bodies up to the limit and aborts beyond it", async () => {
    const exact = new AbortController();
    await expect(
      readResponseTextLimited(new Response("12345"), exact, 5),
    ).resolves.toBe("12345");
    expect(exact.signal.aborted).toBe(false);

    const streamed = oversized(6);
    const c1 = new AbortController();
    await expect(
      readResponseTextLimited(streamed.response, c1, 5),
    ).rejects.toThrow(/exceeds/);
    expect(c1.signal.aborted).toBe(true);
    expect(streamed.state.cancelled).toBe(true);

    const declared = oversized(1);
    const declaredResponse = new Response(declared.response.body, {
      headers: { "content-length": "100" },
    });
    const c2 = new AbortController();
    await expect(
      readResponseTextLimited(declaredResponse, c2, 5),
    ).rejects.toThrow(/exceeds/);
    expect(c2.signal.aborted).toBe(true);
  });

  it("discards oversized CSV, RSS and ESPN responses", async () => {
    const signals: AbortSignal[] = [];
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input, init) => {
        if (init?.signal) signals.push(init.signal);
        const size = String(input).includes(".csv")
          ? MAX_CSV_BYTES + 1
          : MAX_NEWS_BYTES + 1;
        return oversized(size).response;
      });

    const rosters = await fetchNflPublicRosters();
    expect(rosters.rows).toEqual([]);
    expect(rosters.error).toContain("temporarily unavailable");
    const before = fetchMock.mock.calls.length;
    await fetchNflPublicInjuries();
    expect(fetchMock.mock.calls.length).toBe(before + 1);

    expect((await fetchLiveNflNews()).unavailable).toBe(true);
    expect(await fetchEspnNflArticles()).toEqual([]);
    expect(signals.length).toBeGreaterThan(0);
    for (const signal of signals) expect(signal.aborted).toBe(true);
  });
});
