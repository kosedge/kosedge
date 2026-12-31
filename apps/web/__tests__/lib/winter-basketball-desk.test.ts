import { describe, expect, it } from "vitest";
import { DESK_NOTES } from "@/lib/insights/content/desk-notes";
import {
  LEGACY_CONTENT_HASHES,
  hashRenderedCatalog,
  INSIGHT_PUBLISH_REGISTRY,
} from "@/lib/insights/publishing";
import { isPublicProPath } from "@/lib/pro-public-paths";
import {
  ARCHIVED_PRO_DESK_NOTE_COPY,
  WINTER_BASKETBALL_DESKS,
  WINTER_DESK_PRINCIPLE,
  getWinterBasketballDesk,
} from "@/lib/winter-basketball-desk";

describe("winter basketball desk", () => {
  it("links only existing cleared NBA and CBB Insights plus methodology", () => {
    expect(WINTER_DESK_PRINCIPLE).toMatch(/number is the product/i);
    const nba = getWinterBasketballDesk("nba");
    const cbb = getWinterBasketballDesk("ncaam");
    expect(nba?.insights.map((l) => l.href)).toEqual([
      "/insights/notes/nba-process-note-thin-slate",
      "/insights/sports/nba",
      "/insights/doctrine",
    ]);
    expect(cbb?.insights.map((l) => l.href)).toEqual([
      "/insights/notes/cbb-market-vs-power",
      "/insights/sports/ncaam",
      "/insights/doctrine",
    ]);
    for (const desk of [nba, cbb]) {
      expect(desk?.methodology.map((l) => l.href)).toEqual([
        "/methodology",
        "/limitations",
        "/pro/model-transparency",
      ]);
    }
  });

  it("preserves Insights catalog hashes for the linked Pro notes", () => {
    for (const slug of [
      "nba-process-note-thin-slate",
      "cbb-market-vs-power",
    ] as const) {
      const article = DESK_NOTES.find((n) => n.slug === slug);
      const record = INSIGHT_PUBLISH_REGISTRY[slug];
      expect(article, slug).toBeTruthy();
      expect(record, slug).toBeTruthy();
      expect(record.legacy?.contentHash).toBe(LEGACY_CONTENT_HASHES[slug]);
      expect(hashRenderedCatalog(article!, record)).toBe(
        record.legacy?.contentHash,
      );
    }
  });

  it("does not open calculator routes as public Pro paths", () => {
    expect(isPublicProPath("/pro/tools/market-calculator")).toBe(false);
    expect(isPublicProPath("/pro/nba/calculator")).toBe(false);
    expect(isPublicProPath("/pro/ncaam/calculator")).toBe(false);
    expect(WINTER_BASKETBALL_DESKS.nba.calculatorHref).toBe(
      "/pro/nba/calculator",
    );
  });

  it("does not tell members the Pro body is served once they are entitled", () => {
    for (const desk of Object.values(WINTER_BASKETBALL_DESKS)) {
      expect(desk.insights[0].hint).toBe(ARCHIVED_PRO_DESK_NOTE_COPY);
      expect(desk.insights[0].hint.toLowerCase()).not.toMatch(/until entitled/);
      expect(desk.insights[0].hint.toLowerCase()).not.toMatch(/cleared/);
      expect(desk.insights[0].hint.toLowerCase()).not.toMatch(
        /pro members will see/,
      );
    }
  });

  it("does not sell Edge Board as a live number product", () => {
    for (const desk of Object.values(WINTER_BASKETBALL_DESKS)) {
      for (const board of desk.boards) {
        expect(board.hint.toLowerCase()).not.toContain("live quote");
        expect(board.hint.toLowerCase()).toMatch(
          /shell|empty|gated|unavailable/,
        );
      }
    }
  });
});
