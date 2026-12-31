import { describe, expect, it } from "vitest";
import {
  classifyLineCurveSport,
  collectOptimizeLineCurveSports,
  collectPostLineCurveSports,
  lineCurveSportsMismatch,
  optimizeLegMissingSport,
} from "@/lib/line-curve/sport-gate";

describe("line-curve sport allowlist", () => {
  it("gates nfl, cfb, ncaaf; rejects football as ambiguous", () => {
    expect(classifyLineCurveSport("nfl")).toEqual({
      kind: "football",
      sport: "nfl",
    });
    expect(classifyLineCurveSport("cfb")).toEqual({
      kind: "football",
      sport: "cfb",
    });
    expect(classifyLineCurveSport("ncaaf")).toEqual({
      kind: "football",
      sport: "cfb",
    });
    expect(classifyLineCurveSport("football")).toEqual({
      kind: "rejected",
      sport: "football",
    });
    expect(classifyLineCurveSport("")).toMatchObject({ kind: "rejected" });
    expect(classifyLineCurveSport(undefined)).toMatchObject({
      kind: "rejected",
    });
    expect(classifyLineCurveSport("unknown")).toMatchObject({
      kind: "rejected",
    });
  });

  it("allows only listed non-football sports", () => {
    expect(classifyLineCurveSport("nba").kind).toBe("allowlisted");
    expect(classifyLineCurveSport("mlb").kind).toBe("allowlisted");
    expect(classifyLineCurveSport("nhl").kind).toBe("allowlisted");
    expect(classifyLineCurveSport("wnba").kind).toBe("allowlisted");
    expect(classifyLineCurveSport("ncaam").kind).toBe("allowlisted");
    expect(classifyLineCurveSport("soccer").kind).toBe("rejected");
  });

  it("collects every sport on an optimize payload", () => {
    expect(
      collectOptimizeLineCurveSports({
        sport: "nfl",
        legA: { snapshot: { sport: "cfb" }, model: { sport: "nba" } },
        legB: { snapshot: { sport: "nfl" }, model: { sport: "ncaaf" } },
      }),
    ).toEqual(["nfl", "cfb", "nba", "nfl", "ncaaf"]);
  });

  it("collects POST body, snapshot, and model sports", () => {
    expect(
      collectPostLineCurveSports({
        sport: "nfl",
        snapshot: { sport: "cfb" },
        model: { sport: "nfl" },
      }),
    ).toEqual(["nfl", "cfb", "nfl"]);
  });

  it("detects sport mismatch across POST fields", () => {
    expect(lineCurveSportsMismatch(["nfl", "nfl", "nfl"])).toBe(false);
    expect(lineCurveSportsMismatch(["nfl", "cfb"])).toBe(true);
    expect(lineCurveSportsMismatch(["nfl", null, ""])).toBe(false);
  });

  it("fail-closes optimize legs that omit sport", () => {
    expect(
      optimizeLegMissingSport({
        sport: "nba",
        legA: { snapshot: {}, model: { sport: "nba" } },
        legB: { snapshot: { sport: "nba" }, model: { sport: "nba" } },
      }),
    ).toBe(true);
    expect(
      optimizeLegMissingSport({
        sport: "nba",
        legA: { snapshot: { sport: "nba" }, model: { sport: "nba" } },
        legB: { snapshot: { sport: "nba" }, model: { sport: "nba" } },
      }),
    ).toBe(false);
    expect(optimizeLegMissingSport({})).toBe(false);
  });
});
