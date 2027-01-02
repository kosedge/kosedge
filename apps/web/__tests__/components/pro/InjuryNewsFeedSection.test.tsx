import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

vi.mock("server-only", () => ({}));

import InjuryNewsFeedSection from "@/components/pro/InjuryNewsFeedSection";
import { fetchInjuryNewsFeed } from "@/lib/nfl-injury-news";
import {
  fetchNflInjuryUpdates,
  generateNflInjuryUpdates,
  parseInjuryReportTime,
} from "@/lib/nfl-injury-updates";
import { clearNflPublicIntelCache } from "@/lib/nfl-public-intel";
import { MAX_CSV_BYTES } from "@/lib/public-feed-safety";
import { fetchSportInjuryNewsFeed } from "@/lib/sport-injury-news";

function row(overrides: Record<string, string> = {}): Record<string, string> {
  return {
    season: "2026",
    week: "17",
    team: "BUF",
    gsis_id: "1",
    full_name: "Test Player",
    position: "WR",
    report_status: "Out",
    report_primary_injury: "Knee",
    practice_status: "Did Not Participate In Practice",
    date_modified: "2027-01-01 21:30:00",
    ...overrides,
  };
}

const CSV = [
  "season,week,team,gsis_id,full_name,position,report_status,report_primary_injury,practice_status,date_modified",
  "2026,16,BUF,1,Test Player,WR,Questionable,Knee,Limited Participation in Practice,2026-12-25T21:00:00Z",
  "2026,17,BUF,1,Test Player,WR,Out,Knee,Did Not Participate In Practice,",
  "2026,17,LA,2,Other Player,RB,Doubtful,Ankle,Limited Participation in Practice,2027-01-01T21:30:00Z",
].join("\n");

const OFF = [undefined, "", "false", "TRUE", "1", " true"];

beforeEach(() => {
  clearNflPublicIntelCache();
  vi.restoreAllMocks();
  vi.stubEnv("NFL_THIRD_PARTY_INJURY_NEWS_ENABLED", undefined);
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("nflverse injury updates generator", () => {
  it("describes a status change against the previous report", () => {
    const [item] = generateNflInjuryUpdates(
      [
        row(),
        row({
          week: "16",
          report_status: "Questionable",
          practice_status: "Limited Participation in Practice",
          date_modified: "2026-12-25T21:00:00Z",
        }),
      ],
      2026,
    );
    expect(item.change).toBe("listed as Out (Week 16 report: Questionable)");
    expect(item.text).toContain("Test Player (BUF, WR)");
    expect(item.text).toContain("Injury: Knee");
    expect(item.text).toContain(
      "Practice: Did Not Participate In Practice (Week 16 report: Limited Participation in Practice).",
    );
  });

  it("describes new designations and practice-only reports", () => {
    const items = generateNflInjuryUpdates(
      [
        row({ week: "16", report_status: "" }),
        row({ report_status: "Questionable" }),
        row({
          gsis_id: "2",
          full_name: "New Player",
          report_status: "Doubtful",
        }),
        row({
          gsis_id: "3",
          full_name: "Practice Player",
          report_status: "",
          report_primary_injury: "",
          practice_primary_injury: "Hamstring",
          practice_status: "Limited Participation in Practice",
        }),
      ],
      2026,
    );
    expect(
      items.find((i) => i.player === "Test Player" && i.week === 17)?.change,
    ).toBe("listed as Questionable (Week 16 report: no game designation)");
    expect(items.find((i) => i.player === "New Player")?.change).toBe(
      "newly listed as Doubtful",
    );
    expect(items.find((i) => i.player === "Practice Player")?.text).toContain(
      "newly added to the injury report with no game designation. Injury: Hamstring.",
    );
  });

  it("uses neutral wording when the recorded injury differs between weeks", () => {
    const [item] = generateNflInjuryUpdates(
      [
        row({
          week: "16",
          report_status: "Questionable",
          report_primary_injury: "Concussion",
          practice_status: "Limited Participation in Practice",
        }),
        row({
          week: "17",
          report_status: "Out",
          report_primary_injury: "Stinger",
          practice_status: "Did Not Participate In Practice",
        }),
      ],
      2026,
    );
    expect(item.change).toBe("listed as Out (Week 16 report: Questionable)");
    expect(item.text).toBe(
      "Test Player (BUF, WR): listed as Out (Week 16 report: Questionable). Injury: Stinger. Practice: Did Not Participate In Practice (Week 16 report: Limited Participation in Practice).",
    );
    expect(item.text).not.toMatch(/upgrad|downgrad|still listed|newly listed/i);
  });

  it.each([
    ["Out", "Questionable", "listed as Questionable (Week 10 report: Out)"],
    ["Out", "Out", "listed as Out (Week 10 report: Out)"],
    [
      "Questionable",
      "",
      "no game designation listed (Week 10 report: Questionable)",
    ],
  ])(
    "names the earlier report week for %s followed by %s",
    (previousStatus, currentStatus, expected) => {
      const [item] = generateNflInjuryUpdates(
        [
          row({ week: "10", report_status: previousStatus }),
          row({ week: "17", report_status: currentStatus }),
        ],
        2026,
      );
      expect(item.change).toBe(expected);
      expect(item.text).not.toMatch(
        /upgrad|downgrad|still listed|newly listed/i,
      );
    },
  );

  it("shows ET report times and time unavailable for missing or invalid dates", () => {
    const items = generateNflInjuryUpdates(
      [
        row({ gsis_id: "1", date_modified: "" }),
        row({ gsis_id: "2", date_modified: "not a date" }),
        row({ gsis_id: "3", date_modified: "2027-01-01 21:30:00" }),
        row({ gsis_id: "4", date_modified: "2027-01-01T23:00:00Z" }),
      ],
      2026,
    );
    expect(items[0].reportedAt).toBe("2027-01-01T23:00:00.000Z");
    expect(items[1].reportedAtLabel).toBe("Jan 1, 2027, 4:30 PM EST");
    for (const item of items.slice(2)) {
      expect(item.reportedAt).toBeNull();
      expect(item.reportedAtLabel).toBe("time unavailable");
    }
    expect(parseInjuryReportTime("2026-02-31 12:00:00")).toBeNull();
    expect(parseInjuryReportTime("2026-09-04 20:00:00")).toBe(
      "2026-09-04T20:00:00.000Z",
    );
  });

  it("limits the feed to the current season, latest weeks, and selected team", () => {
    const items = generateNflInjuryUpdates(
      [
        row({ week: "10", gsis_id: "9" }),
        row({ week: "16" }),
        row({ week: "17" }),
        row({ season: "2025", week: "18", full_name: "Old Season" }),
        row({ team: "LA", gsis_id: "2", full_name: "Other Player" }),
      ],
      2026,
      { team: "LAR" },
    );
    expect(items.map((i) => i.player)).toEqual(["Other Player"]);

    const all = generateNflInjuryUpdates(
      [
        row({ week: "10", gsis_id: "9" }),
        row({ week: "16" }),
        row({ week: "17" }),
      ],
      2026,
    );
    expect(all.map((i) => i.week)).toEqual([17, 16]);
  });
});

describe("third-party injury news flag", () => {
  it.each(OFF)(
    "does not fetch third-party sources when flag is %j",
    async (value) => {
      vi.stubEnv("NFL_THIRD_PARTY_INJURY_NEWS_ENABLED", value);
      vi.stubEnv("NFL_LIVE_NEWS_WIRE_ENABLED", undefined);
      const fetcher = vi.spyOn(globalThis, "fetch");
      expect(await fetchInjuryNewsFeed()).toEqual([]);
      expect(await fetchSportInjuryNewsFeed("nfl")).toEqual([]);
      expect(await fetchSportInjuryNewsFeed("nba")).toEqual([]);
      expect(fetcher).not.toHaveBeenCalled();
    },
  );

  it("fetches the existing sources only when exactly true", async () => {
    vi.stubEnv("NFL_THIRD_PARTY_INJURY_NEWS_ENABLED", "true");
    const fetcher = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () => new Response("", { status: 503 }));
    await fetchInjuryNewsFeed();
    const urls = fetcher.mock.calls.map((c) => String(c[0]));
    expect(urls.some((u) => u.includes("espn.com"))).toBe(true);
    expect(urls.some((u) => u.includes("rotowire.com"))).toBe(true);
    expect(urls.some((u) => u.includes("rotoworld.com"))).toBe(true);
    expect(urls.some((u) => u.includes("vsin.com"))).toBe(true);
  });
});

describe("nflverse injury updates feed", () => {
  it("uses the fixed nflverse URL, caches data, and renders attribution", async () => {
    const fetcher = vi.spyOn(globalThis, "fetch").mockImplementation(
      async () =>
        new Response(CSV, {
          status: 200,
          headers: { "last-modified": "Sat, 02 Jan 2027 07:01:09 GMT" },
        }),
    );
    const updates = await fetchNflInjuryUpdates({ team: "BUF" });
    await fetchNflInjuryUpdates({ team: "https://example.com" });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0][0]).toBe(
      "https://github.com/nflverse/nflverse-data/releases/download/injuries/injuries_2026.csv",
    );
    expect(fetcher.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);

    render(<InjuryNewsFeedSection sportLabel="NFL" updates={updates} />);
    expect(
      screen.getByRole("link", { name: "Injury data: nflverse (CC-BY 4.0)" }),
    ).toHaveAttribute("href", "https://github.com/nflverse/nflverse-data");
    expect(
      screen.getByText(/As of Jan 2, 2027, 2:01 AM EST/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/listed as Out \(Week 16 report: Questionable\)/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Report updated: time unavailable/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Other Player/)).not.toBeInTheDocument();
  });

  it.each(["network", "http", "invalid", "oversized"])(
    "renders a fallback on %s failure",
    async (kind) => {
      vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
        if (kind === "network") throw new Error("private upstream error");
        if (kind === "http") return new Response("", { status: 503 });
        if (kind === "oversized")
          return new Response(CSV, {
            headers: { "content-length": String(MAX_CSV_BYTES + 1) },
          });
        return new Response("unexpected,data\n1,2");
      });
      const updates = await fetchNflInjuryUpdates();
      expect(updates.items).toEqual([]);
      expect(updates.error).toBe(
        "NFL injury updates are temporarily unavailable.",
      );
      render(<InjuryNewsFeedSection sportLabel="NFL" updates={updates} />);
      expect(
        screen.getByText("NFL injury updates are temporarily unavailable."),
      ).toBeInTheDocument();
      expect(
        screen.queryByText(/private upstream error/),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: "Injury data: nflverse (CC-BY 4.0)" }),
      ).toBeInTheDocument();
    },
  );
});
