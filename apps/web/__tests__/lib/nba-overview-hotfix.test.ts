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
    expect(glance[0].body).toBe(
      "Archived Pro desk note. Pro article coming soon.",
    );
    expect(glance[0].body.toLowerCase()).not.toMatch(/cleared/);

    const desk = getSportDeskConfig("nba");
    const cardHrefs = desk.cards.map((c) => c.href);
    expect(cardHrefs).toContain("/insights/notes/nba-process-note-thin-slate");
    expect(cardHrefs).toContain("/pro/nba/calculator");
    expect(cardHrefs).toContain("/methodology");
    expect(desk.pathLabel).toBe("Insights → Calculator → Methodology");
    expect(desk.cards[0].description).toBe(
      "Archived Pro desk note. Pro article coming soon.",
    );
    expect(desk.cards[0].description.toLowerCase()).not.toMatch(/cleared/);
    expect(desk.pathSubtitle.toLowerCase()).not.toMatch(/cleared/);

    const cbb = getSportDeskConfig("ncaam");
    expect(cbb.cards[0].description).toBe(
      "Archived Pro desk note. Pro article coming soon.",
    );
    expect(cbb.cards[0].description.toLowerCase()).not.toMatch(/cleared/);
    expect(cbb.pathSubtitle.toLowerCase()).not.toMatch(/cleared/);
  });
});
