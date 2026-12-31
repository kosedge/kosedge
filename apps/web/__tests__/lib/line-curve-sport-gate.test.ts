import { describe, expect, it } from "vitest";
import {
  classifyLineCurveSport,
  collectOptimizeLineCurveSports,
} from "@/lib/line-curve/sport-gate";

describe("line-curve sport allowlist", () => {
  it("gates nfl, cfb, ncaaf, football, unknown, and empty", () => {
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
      kind: "football",
      sport: "cfb",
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
});
