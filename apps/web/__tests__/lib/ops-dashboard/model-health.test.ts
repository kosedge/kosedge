import { describe, expect, it } from "vitest";
import { classifySportModelHealth } from "@/lib/ops-dashboard/model-health";

describe("classifySportModelHealth", () => {
  it("is unknown when the sport has no readiness probe", () => {
    const item = classifySportModelHealth({ sport: "nba", c10Holds: false });
    expect(item.state).toBe("unknown");
    expect(item.detail).toMatch(/not wired/i);
  });

  it("is offline-expected for NFL while C10 holds even if readiness is go", () => {
    const item = classifySportModelHealth({
      sport: "nfl",
      c10Holds: true,
      nfl: { status: "go", reasons: [], sampleSize: 16, clvOk: true },
    });
    expect(item.state).toBe("offline-expected");
    expect(item.detail).toMatch(/not a pass/i);
  });

  it("is offline-expected for CFB while C10 holds even if engine_version is set", () => {
    const item = classifySportModelHealth({
      sport: "cfb",
      c10Holds: true,
      cfb: { engine_version: "cfb-season-engine-v0.5.1-ui" },
    });
    expect(item.state).toBe("offline-expected");
  });

  it("is ok for NFL go when C10 is cleared", () => {
    const item = classifySportModelHealth({
      sport: "nfl",
      c10Holds: false,
      nfl: { status: "go", reasons: [], sampleSize: 16, clvOk: true },
    });
    expect(item.state).toBe("ok");
  });

  it("is degraded for NFL no-go", () => {
    const item = classifySportModelHealth({
      sport: "nfl",
      c10Holds: false,
      nfl: {
        status: "no-go",
        reasons: ["low_sample_size"],
        sampleSize: 0,
        clvOk: null,
      },
    });
    expect(item.state).toBe("degraded");
    expect(item.detail).toBe("low_sample_size");
  });

  it("is unknown for NFL unknown", () => {
    const item = classifySportModelHealth({
      sport: "nfl",
      c10Holds: false,
      nfl: {
        status: "unknown",
        reasons: [],
        sampleSize: null,
        clvOk: null,
        error: "MODEL_SERVICE_URL unset",
      },
    });
    expect(item.state).toBe("unknown");
  });

  it("is ok for CFB engine when C10 is cleared", () => {
    const item = classifySportModelHealth({
      sport: "cfb",
      c10Holds: false,
      cfb: { engine_version: "cfb-season-engine-v0.5.1-ui" },
    });
    expect(item.state).toBe("ok");
  });

  it("is degraded for CFB engine errors", () => {
    const item = classifySportModelHealth({
      sport: "cfb",
      c10Holds: false,
      cfb: { engine_version: "", error: "Status failed (503)" },
    });
    expect(item.state).toBe("degraded");
  });
});
