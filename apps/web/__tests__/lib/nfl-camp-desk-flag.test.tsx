import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

vi.mock("server-only", () => ({}));

import { buildNflCampDesk } from "@/lib/nfl-camp-desk";

const now = new Date("2027-01-02T10:00:00Z");

beforeEach(() => {
  vi.restoreAllMocks();
  vi.stubEnv("NFL_LIVE_NEWS_WIRE_ENABLED", undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

function espnResponse() {
  return new Response(
    JSON.stringify({
      articles: [
        {
          id: 1,
          headline: "Bills report a training camp injury",
          description: "Practice update",
          published: "2027-01-02T09:00:00Z",
          links: { web: { href: "https://www.espn.com/nfl/story/1" } },
        },
      ],
    }),
    { status: 200 },
  );
}

describe("NFL Camp Desk live news flag", () => {
  it.each([undefined, "", "false", "TRUE", "1", " true"])(
    "makes no request and returns no third-party news when the flag is %j",
    async (value) => {
      vi.stubEnv("NFL_LIVE_NEWS_WIRE_ENABLED", value);
      const fetcher = vi
        .spyOn(globalThis, "fetch")
        .mockImplementation(async () => espnResponse());

      const desk = await buildNflCampDesk({ now });

      expect(fetcher).not.toHaveBeenCalled();
      expect(desk.wire).toEqual([]);
      expect(desk.news).toEqual([]);
      expect(desk.injuryNews).toEqual([]);
      expect(desk.diagnostics.newsCount).toBe(0);
      expect(desk.diagnostics.injuryNewsCount).toBe(0);
      expect(desk.beats.length).toBeGreaterThan(0);
    },
  );

  it("fetches and includes ESPN articles when the flag is exactly true", async () => {
    vi.stubEnv("NFL_LIVE_NEWS_WIRE_ENABLED", "true");
    const fetcher = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () => espnResponse());

    const desk = await buildNflCampDesk({ now });

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(String(fetcher.mock.calls[0][0])).toBe(
      "https://site.api.espn.com/apis/site/v2/sports/football/nfl/news?limit=50",
    );
    expect(desk.wire.map((item) => item.headline)).toEqual([
      "Bills report a training camp injury",
    ]);
    expect(desk.news).toEqual(desk.wire);
    expect(desk.injuryNews).toEqual(desk.wire);
  });

  it("keeps the same KosEdge desk content when third-party news is disabled", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      espnResponse(),
    );
    const disabled = await buildNflCampDesk({ now });
    vi.stubEnv("NFL_LIVE_NEWS_WIRE_ENABLED", "true");
    const enabled = await buildNflCampDesk({ now });

    expect(disabled.kosedgeCards).toEqual(enabled.kosedgeCards);
    expect(disabled.archiveCards).toEqual(enabled.archiveCards);
    expect(disabled.activeDeskDate).toEqual(enabled.activeDeskDate);
  });

  it("renders the Club Desk page without fetching when the flag is off", async () => {
    const fetcher = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Unexpected network request"));
    const { default: NflClubDeskPage } =
      await import("@/app/(pro)/pro/nfl/club/page");

    render(await NflClubDeskPage({ searchParams: Promise.resolve({}) }));

    expect(fetcher).not.toHaveBeenCalled();
    expect(screen.getByTestId("camp-desk-shelf")).toBeInTheDocument();
  });
});
