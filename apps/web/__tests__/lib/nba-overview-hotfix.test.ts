import { describe, expect, it } from "vitest";
import { getTonightGames } from "@/lib/edge-board-tonight";
import { getSportDeskConfig } from "@/lib/pro-sport-desk";
import { getSportGlance } from "@/lib/sport-overview";

describe("NBA overview desk wiring", () => {
  it("getTonightGames returns an array without throwing", async () => {
    const games = await getTonightGames("nba");
    expect(Array.isArray(games)).toBe(true);
  });

  it("glance and desk lead with Insights, calculator, and methodology", () => {
    const glance = getSportGlance("nba");
    const hrefs = glance.map((g) => g.href);
    expect(hrefs).toContain("/insights/notes/nba-process-note-thin-slate");
    expect(hrefs).toContain("/pro/nba/calculator");
    expect(hrefs).toContain("/methodology");

    const desk = getSportDeskConfig("nba");
    const cardHrefs = desk.cards.map((c) => c.href);
    expect(cardHrefs).toContain("/insights/notes/nba-process-note-thin-slate");
    expect(cardHrefs).toContain("/pro/nba/calculator");
    expect(cardHrefs).toContain("/methodology");
    expect(desk.pathLabel).toBe("Insights → Calculator → Methodology");
    expect(desk.cards[0].description).toMatch(/not yet published/);
    expect(desk.cards[0].description).not.toMatch(/until entitled/);

    const cbb = getSportDeskConfig("ncaam");
    expect(cbb.cards[0].description).toMatch(/not yet published/);
    expect(cbb.cards[0].description).not.toMatch(/until entitled/);
  });
});
