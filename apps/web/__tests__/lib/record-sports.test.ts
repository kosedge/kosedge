import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { recordSportTrackingState } from "@/lib/record-sports";
import { SPORTS } from "@/lib/sports";

describe("recordSportTrackingState", () => {
  it("tracks CFB and NFL", () => {
    expect(recordSportTrackingState("cfb")).toBe("tracked");
    expect(recordSportTrackingState("NFL")).toBe("tracked");
  });

  it("marks other known sports as not yet tracked", () => {
    for (const sport of ["nba", "mlb", "nhl", "wnba", "ncaam"] as const) {
      expect(recordSportTrackingState(sport)).toBe("not_yet_tracked");
    }
  });

  it("keeps unknown tokens unknown", () => {
    expect(recordSportTrackingState("xyz")).toBe("unknown");
    expect(recordSportTrackingState("")).toBe("unknown");
    expect(recordSportTrackingState(undefined)).toBe("unknown");
  });

  it("covers every configured sport key", () => {
    for (const sport of SPORTS) {
      const state = recordSportTrackingState(sport.key);
      expect(["tracked", "not_yet_tracked"]).toContain(state);
    }
  });

  it("record page shows not-yet-tracked copy for known untracked sports", () => {
    const src = readFileSync(
      path.join(process.cwd(), "app/record/[sport]/page.tsx"),
      "utf8",
    );
    expect(src).toContain("Not yet tracked");
    expect(src).toContain('tracking === "not_yet_tracked"');
    expect(src).not.toMatch(
      /!supported \|\| \(sport == null && sportKey !== "cfb"\)/,
    );
  });
});
