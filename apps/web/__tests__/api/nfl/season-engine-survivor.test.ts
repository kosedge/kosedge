import { beforeEach, describe, expect, it, vi } from "vitest";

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

import { NextResponse } from "next/server";
import { POST } from "@/app/api/nfl/season-engine/survivor/route";
import { fetchSeasonEngineSurvivor } from "@/lib/nfl-season-engine";
import { gateEntitledOrInternalSecret } from "@/lib/auth/internal-secret";
import { footballUncertifiedForecastHttpResponse } from "@/lib/football-internal-qa";

describe("POST /api/nfl/season-engine/survivor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(gateEntitledOrInternalSecret).mockResolvedValue(null);
    vi.mocked(footballUncertifiedForecastHttpResponse).mockResolvedValue(null);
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
});
