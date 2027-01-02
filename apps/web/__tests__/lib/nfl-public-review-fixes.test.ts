// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { GET as getNews } from "@/app/api/nfl/public-news/route";
import { GET as getRosters } from "@/app/api/nfl/public-rosters/route";
import { fetchEspnNflArticles, fetchLiveNflNews } from "@/lib/nfl-espn-news";
import {
  clearNflPublicIntelCache,
  fetchNflPublicInjuries,
  fetchNflPublicRosters,
} from "@/lib/nfl-public-intel";

const ROSTERS = [
  "season,team,position,jersey_number,status,full_name,gsis_id,week",
  "2026,BUF,QB,17,ACT,Active Player,1,17",
  "2026,LA,QB,9,ACT,Rams Player,2,17",
  "2026,BUF,WR,12,RES,Reserve Player,3,17",
  "2026,BUF,WR,13,IR,Injured Player,4,17",
  "2026,BUF,WR,14,,Missing Status,5,17",
  "2026,BUF,WR,15,PUP,Pup Player,6,17",
  "2026,LA,C,60,ACT,Former Player,7,10",
  "2026,BUF,C,61,ACT,No Week,8,",
].join("\n");

const INJURIES = [
  "season,week,team,gsis_id,full_name,report_status,report_primary_injury",
  "2026,17,BUF,1,Active Player,Questionable,Ankle",
].join("\n");

function mockData(options: { dates?: boolean; failInjuries?: boolean } = {}) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = String(input);
    if (url.includes("roster_")) {
      return new Response(ROSTERS, {
        headers: options.dates
          ? { "last-modified": "Fri, 01 Jan 2027 17:04:03 GMT" }
          : {},
      });
    }
    if (url.includes("injuries_")) {
      if (options.failInjuries) return new Response("", { status: 503 });
      return new Response(INJURIES, {
        headers: options.dates
          ? { "last-modified": "Fri, 01 Jan 2027 17:01:15 GMT" }
          : {},
      });
    }
    return new Response("", { status: 404 });
  });
}

describe("public NFL data and news gate", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    clearNflPublicIntelCache();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("returns only ACT roster rows from the latest week", async () => {
    mockData({ dates: true });
    const result = await fetchNflPublicRosters();
    expect(result.week).toBe(17);
    expect(result.rows.map((row) => row.player_name)).toEqual([
      "Active Player",
      "Rams Player",
    ]);
    expect(result.as_of).toBe("2027-01-01T17:04:03.000Z");
    expect(result.injury_as_of).toBe("2027-01-01T17:01:15.000Z");
    expect(result.injuries_error).toBeUndefined();
  });

  it("does not use roster status as a missing injury report status", async () => {
    mockData();
    const result = await fetchNflPublicRosters({ team: "LAR" });
    expect(result.rows[0]?.report_status).toBeNull();
    expect(result.rows[0]?.injury).toBeNull();
  });

  it("keeps as-of null when Last-Modified is missing or invalid", async () => {
    const fetchMock = mockData();
    const rosters = await fetchNflPublicRosters();
    const injuries = await fetchNflPublicInjuries();
    expect(rosters.as_of).toBeNull();
    expect(rosters.injury_as_of).toBeNull();
    expect(injuries.as_of).toBeNull();
    for (const call of fetchMock.mock.calls) {
      expect(call[1]?.cache).toBe("no-store");
    }
    const api = await getRosters(
      new Request("https://kosedge.com/api/nfl/public-rosters"),
    );
    const body = await api.json();
    expect(body.asOf).toBeNull();
    expect(api.headers.get("cache-control")).toBe("public, s-maxage=1800");

    clearNflPublicIntelCache();
    vi.spyOn(globalThis, "fetch").mockImplementation(
      async () =>
        new Response(INJURIES, {
          headers: { "last-modified": "not a date" },
        }),
    );
    expect((await fetchNflPublicInjuries()).as_of).toBeNull();
  });

  it("marks injuries unavailable when only the injury file fails", async () => {
    mockData({ dates: true, failInjuries: true });
    const result = await fetchNflPublicRosters();
    expect(result.rows).toHaveLength(2);
    expect(result.injuries_error).toBe(
      "Live NFL injury data is temporarily unavailable.",
    );
    expect(result.injury_as_of).toBeNull();
    for (const row of result.rows) {
      expect(row.report_status).toBe("Temporarily unavailable");
      expect(row.injury).toBe("Temporarily unavailable");
    }
  });

  it("returns unavailable for unsupported seasons without substituting 2026", async () => {
    const fetchMock = mockData();
    for (const season of [2019, 2027]) {
      const rosters = await fetchNflPublicRosters({ season });
      const injuries = await fetchNflPublicInjuries({ season });
      expect(rosters.rows).toEqual([]);
      expect(rosters.season).toBeNull();
      expect(rosters.error).toBe(
        "Live NFL roster data is temporarily unavailable.",
      );
      expect(injuries.rows).toEqual([]);
      expect(injuries.error).toBe(
        "Live NFL injury data is temporarily unavailable.",
      );
    }
    for (const season of ["2019", "2027", "", "abc", "2025.5"]) {
      const response = await getRosters(
        new Request(
          "https://kosedge.com/api/nfl/public-rosters?season=" + season,
        ),
      );
      expect(response.status, season).toBe(503);
      const body = await response.json();
      expect(body.rows).toEqual([]);
      expect(body.season).toBeNull();
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(["", "false", "1", "TRUE"])(
    "disables the news wire when the flag is %j",
    async (value) => {
      vi.stubEnv("NFL_LIVE_NEWS_WIRE_ENABLED", value);
      const fetchMock = vi.spyOn(globalThis, "fetch");
      const result = await fetchLiveNflNews();
      expect(result.unavailable).toBe(true);
      expect(result.items).toEqual([]);
      const response = await getNews(
        new Request("https://kosedge.com/api/nfl/public-news"),
      );
      expect(response.status).toBe(503);
      expect((await response.json()).error).toBe(
        "Live NFL news is temporarily unavailable.",
      );
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("is off when the flag is unset and does not use the ESPN RSS fallback", async () => {
    vi.stubEnv("NFL_LIVE_NEWS_WIRE_ENABLED", undefined);
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () => new Response("", { status: 403 }));
    expect((await fetchLiveNflNews()).unavailable).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await fetchEspnNflArticles()).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("site.api.espn.com");
  });

  it("publishes only headlines when enabled, filters betting and lists failed feeds", async () => {
    vi.stubEnv("NFL_LIVE_NEWS_WIRE_ENABLED", "true");
    const items = [
      "Team signs quarterback",
      "NFL Week 17 best bets",
      "Our week 17 picks",
      "Latest odds and lines",
      "Game predictions",
    ]
      .map(
        (title, i) =>
          "<item><title>" +
          title +
          "</title><link>https://www.espn.com/nfl/" +
          i +
          "</link><description>Third-party summary</description></item>",
      )
      .join("");
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input) =>
        String(input).includes("espn.com/espn/rss")
          ? new Response("<rss><channel>" + items + "</channel></rss>")
          : new Response("", { status: 503 }),
      );
    const result = await fetchLiveNflNews();
    expect(result.items.map((item) => item.headline)).toEqual([
      "Team signs quarterback",
    ]);
    expect(result.items[0]?.description).toBe("");
    expect(result.asOf).toBeNull();
    expect(result.unavailableSources).toEqual(["RotoWire", "ProFootballTalk"]);
    expect(fetchMock.mock.calls[0]?.[1]?.cache).toBe("no-store");

    const response = await getNews(
      new Request("https://kosedge.com/api/nfl/public-news"),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("public, s-maxage=900");
    const body = await response.json();
    expect(body.items).toHaveLength(1);
    expect(body.items[0]).not.toHaveProperty("description");
    expect(body.unavailableSources).toEqual(["RotoWire", "ProFootballTalk"]);
  });
});
