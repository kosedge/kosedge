import { describe, expect, it } from "vitest";
import {
  classifySportFreshness,
  classifyAllSportFreshness,
  rollupPanelState,
} from "@/lib/ops-dashboard/freshness";

describe("classifySportFreshness", () => {
  it("is unknown when the sport has no freshness library", () => {
    const item = classifySportFreshness({ sport: "cfb", c10Holds: false });
    expect(item.state).toBe("unknown");
    expect(item.detail).toMatch(/not wired/i);
  });

  it("is offline-expected for NFL while C10 holds — even if payload looks ok", () => {
    const item = classifySportFreshness({
      sport: "nfl",
      c10Holds: true,
      payload: { status: "ok" },
    });
    expect(item.state).toBe("offline-expected");
    expect(item.detail).toMatch(/not a pass/i);
  });

  it("is ok for NFL when C10 is cleared and freshness is ok", () => {
    const item = classifySportFreshness({
      sport: "nfl",
      c10Holds: false,
      payload: { status: "ok", in_season: true, season: 2026, week: 1 },
    });
    expect(item.state).toBe("ok");
  });

  it("is degraded for owned-data SLO failures", () => {
    const item = classifySportFreshness({
      sport: "nfl",
      c10Holds: false,
      payload: {
        status: "degraded",
        blockers: ["player_props_odds:stale"],
      },
    });
    expect(item.state).toBe("degraded");
  });

  it("is unknown for transport-only probe failure (not board degradation)", () => {
    const item = classifySportFreshness({
      sport: "nfl",
      c10Holds: false,
      payload: {
        status: "failed",
        blockers: ["freshness_timeout"],
      },
    });
    expect(item.state).toBe("unknown");
  });

  it("is unknown for probe_unavailable", () => {
    const item = classifySportFreshness({
      sport: "nfl",
      c10Holds: false,
      payload: {
        status: "probe_unavailable",
        error: "MODEL_SERVICE_URL is not configured.",
      },
    });
    expect(item.state).toBe("unknown");
  });

  it("lists every sport", () => {
    const items = classifyAllSportFreshness({ c10Holds: true });
    expect(items.map((i) => i.label)).toEqual([
      "NFL",
      "CFB",
      "MLB",
      "NBA",
      "NHL",
      "WNBA",
      "NCAAM",
    ]);
    expect(items.find((i) => i.label === "NFL")?.state).toBe(
      "offline-expected",
    );
    expect(items.find((i) => i.label === "CFB")?.state).toBe("unknown");
  });
});

describe("rollupPanelState", () => {
  it("prefers degraded, then unknown, then offline-expected, then ok", () => {
    expect(rollupPanelState(["ok", "degraded"])).toBe("degraded");
    expect(rollupPanelState(["ok", "unknown"])).toBe("unknown");
    expect(rollupPanelState(["ok", "offline-expected"])).toBe(
      "offline-expected",
    );
    expect(rollupPanelState(["ok", "ok"])).toBe("ok");
    expect(rollupPanelState([])).toBe("unknown");
  });
});
