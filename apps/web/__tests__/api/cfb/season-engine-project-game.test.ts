import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/internal-secret", () => ({
  gateEntitledOrInternalSecret: vi.fn(async () => null),
}));

vi.mock("@/lib/cfb-season-engine", () => ({
  fetchCfbProjectGame: vi.fn(),
}));

vi.mock("@/lib/cfb-kei-artifacts", () => ({
  findCfbKeiGame: vi.fn(() => null),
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

import { NextResponse } from "next/server";
import { POST } from "@/app/api/cfb/season-engine/project-game/route";
import { fetchCfbProjectGame } from "@/lib/cfb-season-engine";
import { gateEntitledOrInternalSecret } from "@/lib/auth/internal-secret";
import { footballUncertifiedForecastHttpResponse } from "@/lib/football-internal-qa";

describe("POST /api/cfb/season-engine/project-game", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(gateEntitledOrInternalSecret).mockResolvedValue(null);
    vi.mocked(footballUncertifiedForecastHttpResponse).mockResolvedValue(null);
  });

  it("fails closed with 503 cert:0 when CFB forecasts are uncertified", async () => {
    vi.mocked(footballUncertifiedForecastHttpResponse).mockResolvedValueOnce(
      NextResponse.json(
        {
          error: "cfb_edge_board_unavailable",
          reason: "public_flag_off",
          cert: 0,
        },
        { status: 503 },
      ),
    );
    const res = await POST(
      new Request("http://localhost/api/cfb/season-engine/project-game", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ homeTeam: "UGA", awayTeam: "CLEM" }),
      }),
    );
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.cert).toBe(0);
    expect(fetchCfbProjectGame).not.toHaveBeenCalled();
  });

  it("fails closed when Gate B denies", async () => {
    vi.mocked(gateEntitledOrInternalSecret).mockResolvedValueOnce(
      NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    );
    const res = await POST(
      new Request("http://localhost/api/cfb/season-engine/project-game", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ homeTeam: "UGA", awayTeam: "CLEM" }),
      }),
    );
    expect(res.status).toBe(401);
    expect(fetchCfbProjectGame).not.toHaveBeenCalled();
  });

  it("requires home and away teams", async () => {
    const res = await POST(
      new Request("http://localhost/api/cfb/season-engine/project-game", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ week: 1 }),
      }),
    );
    expect(res.status).toBe(400);
    expect(fetchCfbProjectGame).not.toHaveBeenCalled();
  });

  it("proxies shaped camelCase body to project-game client", async () => {
    vi.mocked(fetchCfbProjectGame).mockResolvedValue({
      ok: true,
      home_team: "UGA",
      away_team: "CLEM",
      spread_home: -4.2,
      expected_total: 57.5,
      home_win_prob: 0.61,
      engine_version: "cfb-season-engine-v0.5.1-ui",
    });

    const res = await POST(
      new Request("http://localhost/api/cfb/season-engine/project-game", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          homeTeam: "UGA",
          awayTeam: "CLEM",
          week: 2,
          neutralSite: true,
          nightGame: false,
        }),
      }),
    );
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(fetchCfbProjectGame).toHaveBeenCalledWith(
      expect.objectContaining({
        homeTeam: "UGA",
        awayTeam: "CLEM",
        week: 2,
        neutralSite: true,
        nightGame: false,
      }),
    );
    expect(data.spread_home).toBe(-4.2);
    expect(data.engine_version).toContain("v0.5.1");
  });
});
