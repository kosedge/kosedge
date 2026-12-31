import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/internal-secret", () => ({
  gateEntitledOrInternalSecret: vi.fn(async () => null),
}));

vi.mock("@/lib/nfl-season-engine", () => ({
  fetchSeasonEngineSurvivor: vi.fn(),
}));

vi.mock("@/lib/football-internal-qa", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/football-internal-qa")>();
  const { NextResponse } = await import("next/server");
  return {
    ...actual,
    footballUncertifiedForecastHttpResponse: vi.fn(async () => null),
    footballForecastJsonResponse: vi.fn(async (_sport, body) =>
      NextResponse.json(body),
    ),
  };
});

vi.mock("@/lib/nfl-fair-lines", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/nfl-fair-lines")>();
  return { ...actual, fetchNflFairLines: vi.fn() };
});

import { NextResponse } from "next/server";
import { POST } from "@/app/api/nfl/season-engine/survivor/route";
import { fetchSeasonEngineSurvivor } from "@/lib/nfl-season-engine";
import { fetchNflFairLines } from "@/lib/nfl-fair-lines";
import { gateEntitledOrInternalSecret } from "@/lib/auth/internal-secret";
import { footballUncertifiedForecastHttpResponse } from "@/lib/football-internal-qa";
import { NFL_EDGE_BOARD_UNAVAILABLE_CODE } from "@/lib/cfb-edge-board-public";
import { T6_NOW_MS } from "../../lib/nfl-t6-fail-closed-fixtures";

const fairBoardOk = {
  season: 2026,
  modelVersion: "synth-t6-fail-closed-v1",
  asOf: null,
  oddsAsOf: null,
  currentWeek: 5,
  count: 1,
  lines: [
    {
      gameId: "SYNTH-T6-2026-W08-FSC@TNV",
      season: 2026,
      week: 5,
      seasonType: "REG",
      startTime: "2026-12-31T21:00:00.000Z",
      gameDate: "2026-12-31",
      homeTeam: "Test North Ville",
      awayTeam: "Fixture South City",
      homeAbbr: "TNV",
      awayAbbr: "FSC",
      homeWinProb: 0.72,
      awayWinProb: 0.28,
      spreadHome: -6.5,
      totalMean: 44.5,
      fairHomeMl: -260,
      fairAwayMl: 210,
      handicapSpreadHome: -6.5,
      handicapTotal: 44.5,
      handicapHomeWinProb: 0.72,
      handicapAwayWinProb: 0.28,
      handicapHomeMl: -260,
      handicapAwayMl: 210,
      modelSpreadHome: -6.5,
      modelTotal: 44.5,
      modelHomeWinProb: 0.72,
      modelAwayWinProb: 0.28,
      modelHomeMl: -260,
      modelAwayMl: 210,
      modelEqualsKei: true,
      keiReprice: null,
      modelVersion: "synth-t6-fail-closed-v1",
      simulationCount: 1000,
      projectionCreatedAt: "2026-12-31T16:00:00.000Z",
      marketHomeMl: -240,
      marketAwayMl: 200,
      marketTotal: 47.5,
      marketSpreadHome: -3.5,
      openSpreadHome: -3.0,
      openTotal: 47.0,
      oddsCapturedAt: "2026-12-31T16:00:00.000Z",
      bestSpreadHome: -3.5,
      bestTotal: 47.5,
      bestSpreadBook: "draftkings",
      bestTotalBook: "draftkings",
      bestSpreadAwayJuice: -110,
      bestSpreadHomeJuice: -110,
      bestTotalOverJuice: -110,
      bestTotalUnderJuice: -110,
      dkSpreadHome: -3.5,
      fdSpreadHome: -3.5,
      stakeSpreadHome: -3.5,
      stakeSpreadBook: "draftkings",
      dkTotal: 47.5,
      fdTotal: 47.5,
      stakeTotal: 47.5,
      stakeTotalBook: "draftkings",
      marketHomeProbNoVig: 0.68,
      mlEdgeProb: 0.04,
      totalEdge: -3.0,
      spreadEdge: 3.0,
      marketJoined: true,
      publishTagSpread: "PASS",
      publishTagTotal: "PASS",
      publishTagMl: "PASS",
      decision: null,
      actionLabelSpread: null,
      actionLabelTotal: null,
    },
  ],
  window: { daysAhead: 120, includePastDays: 2 },
  diagnostics: {
    oddsFeedStatus: "unknown",
    oddsFeedError: null,
    oddsEventsSeen: 0,
    marketJoinedCount: 0,
    bookmakers: [] as string[],
    kosedgeOnly: true,
  },
};

describe("POST /api/nfl/season-engine/survivor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Fixture kickoff is 2026-12-31T21:00Z; freeze before that so wall-clock
    // after kickoff does not strip KEI overlay as kickoff_in_play.
    vi.useFakeTimers({ now: T6_NOW_MS, toFake: ["Date"] });
    vi.mocked(gateEntitledOrInternalSecret).mockResolvedValue(null);
    vi.mocked(footballUncertifiedForecastHttpResponse).mockResolvedValue(null);
    vi.mocked(fetchNflFairLines).mockResolvedValue(fairBoardOk as never);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("fails closed with 503 cert:0 when NFL forecasts are uncertified", async () => {
    vi.mocked(footballUncertifiedForecastHttpResponse).mockResolvedValueOnce(
      NextResponse.json(
        {
          error: "nfl_edge_board_unavailable",
          reason: "public_flag_off",
          cert: 0,
        },
        { status: 503 },
      ),
    );
    const res = await POST(
      new Request("http://localhost/api/nfl/season-engine/survivor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ week: 5, alreadyUsed: ["KC"] }),
      }),
    );
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.cert).toBe(0);
    expect(fetchSeasonEngineSurvivor).not.toHaveBeenCalled();
  });

  it("fails closed when Gate B denies", async () => {
    vi.mocked(gateEntitledOrInternalSecret).mockResolvedValueOnce(
      NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    );
    const res = await POST(
      new Request("http://localhost/api/nfl/season-engine/survivor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ week: 5, alreadyUsed: ["KC"] }),
      }),
    );
    expect(res.status).toBe(401);
    expect(fetchSeasonEngineSurvivor).not.toHaveBeenCalled();
  });

  it("requires week", async () => {
    const res = await POST(
      new Request("http://localhost/api/nfl/season-engine/survivor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ alreadyUsed: ["KC"] }),
      }),
    );
    expect(res.status).toBe(400);
    expect(fetchSeasonEngineSurvivor).not.toHaveBeenCalled();
  });

  it("proxies shaped body and returns ranked picks", async () => {
    vi.mocked(fetchSeasonEngineSurvivor).mockResolvedValue({
      mode: "demo",
      season: 2026,
      week: 5,
      n_sims: 200,
      engine_version: "nfl-season-engine-v1.4.1-hardened",
      already_used: ["KC"],
      ranked_picks: [
        {
          team: "DEN",
          week: 5,
          win_rate: 0.71,
          save_score: 0.56,
          pick_now_score: 0.47,
          opponent: "TEN",
          home_away: "home",
        },
      ],
    });

    const res = await POST(
      new Request("http://localhost/api/nfl/season-engine/survivor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          week: 5,
          alreadyUsed: ["KC"],
          nSims: 200,
        }),
      }),
    );
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(fetchSeasonEngineSurvivor).toHaveBeenCalledWith(
      expect.objectContaining({
        week: 5,
        alreadyUsed: ["KC"],
        nSims: 200,
      }),
    );
    expect(data.ranked_picks[0].team).toBe("DEN");
  });

  it("returns unavailable when fair-lines errors instead of raw engine win probs", async () => {
    vi.mocked(fetchSeasonEngineSurvivor).mockResolvedValue({
      mode: "demo",
      season: 2026,
      week: 5,
      n_sims: 200,
      engine_version: "nfl-season-engine-v1.4.1-hardened",
      already_used: ["KC"],
      ranked_picks: [
        {
          team: "DEN",
          week: 5,
          win_rate: 0.71,
          save_score: 0.56,
          pick_now_score: 0.47,
          opponent: "TEN",
          home_away: "home",
        },
      ],
    });
    vi.mocked(fetchNflFairLines).mockResolvedValue({
      ...fairBoardOk,
      lines: [],
      count: 0,
      error: "Unable to reach model service.",
    } as never);

    const res = await POST(
      new Request("http://localhost/api/nfl/season-engine/survivor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ week: 5, alreadyUsed: ["KC"], nSims: 200 }),
      }),
    );
    const data = await res.json();
    expect(res.status).toBe(503);
    expect(data.error).toBe(NFL_EDGE_BOARD_UNAVAILABLE_CODE);
    expect(data.ranked_picks).toBeUndefined();
    expect(data.rows).toEqual([]);
  });

  it("returns unavailable when ranked_picks is not an array (N-E)", async () => {
    vi.mocked(fetchSeasonEngineSurvivor).mockResolvedValue({
      mode: "demo",
      season: 2026,
      week: 5,
      n_sims: 200,
      engine_version: "nfl-season-engine-v1.4.1-hardened",
      already_used: ["KC"],
      ranked_picks: { team: "DEN", win_rate: 0.71 },
    } as never);

    const res = await POST(
      new Request("http://localhost/api/nfl/season-engine/survivor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ week: 5, alreadyUsed: ["KC"], nSims: 200 }),
      }),
    );
    const data = await res.json();
    expect(res.status).toBe(503);
    expect(data.error).toBe(NFL_EDGE_BOARD_UNAVAILABLE_CODE);
    expect(data.ranked_picks).toBeUndefined();
    expect(data.win_rate).toBeUndefined();
    expect(data.rows).toEqual([]);
  });
});
