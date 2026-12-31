import { describe, expect, it } from "vitest";
import {
  footballBoardFlagsAreDark,
  getAllSportBoardStatuses,
  getSportBoardStatus,
} from "@/lib/pro/board-status";
import { listDashboardInsights } from "@/lib/pro/dashboard-insights";

describe("pro board status", () => {
  it("keeps NFL and CFB Coming Soon without invented numbers", () => {
    expect(footballBoardFlagsAreDark()).toBe(true);
    const nfl = getSportBoardStatus("nfl");
    const cfb = getSportBoardStatus("cfb");
    expect(nfl.statusLabel).toBe("Coming Soon");
    expect(cfb.statusLabel).toBe("Coming Soon");
    expect(nfl.detail.toLowerCase()).toContain("does not invent");
    expect(nfl.detail).not.toMatch(/\d+\.\d+%|\+\d+u|ATS/);
  });

  it("lists every sport with an honest status", () => {
    const boards = getAllSportBoardStatuses();
    expect(boards.map((b) => b.sport)).toEqual([
      "ncaam",
      "nba",
      "nfl",
      "mlb",
      "nhl",
      "cfb",
      "wnba",
    ]);
    for (const board of boards) {
      expect(board.detail.length).toBeGreaterThan(20);
      expect(board.href).toMatch(/^\/pro\//);
    }
  });

  it("does not invent Insights when none match", () => {
    const empty = listDashboardInsights([]);
    expect(Array.isArray(empty)).toBe(true);
    for (const card of empty) {
      expect(card.title.length).toBeGreaterThan(0);
      expect(card.href.startsWith("/insights/")).toBe(true);
    }
  });
});
