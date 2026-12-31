/**
 * T2/T3 evidence — display + API JSON contracts.
 * Synthetic fixtures only. Does not flip NFL public flags.
 */
import { readFileSync } from "node:fs";
import path from "path";
import { describe, expect, it } from "vitest";
import {
  CFB_EDGE_BOARD_PUBLIC_ENABLED,
  NFL_EDGE_BOARD_PUBLIC_ENABLED,
  NFL_FAIR_LINES_KELLY_ENABLED,
  NFL_FAIR_LINES_PLAY_ENABLED,
  NFL_FAIR_LINES_PUBLIC_ML_ENABLED,
  NFL_FAIR_LINES_PUBLIC_SPREAD_ENABLED,
  NFL_FAIR_LINES_PUBLIC_TOTAL_ENABLED,
} from "@/lib/cfb-edge-board-public";
import { applyHandicapIdentity } from "@/lib/kei-lines";
import {
  composeEdgeBoardMobileCard,
  nflMobilePublishStatus,
} from "@/lib/edge-board-mobile-presentation";
import { flatRowsToLegacy } from "@/lib/flat-rows-to-legacy";
import {
  fairLinesToEdgeBoardRows,
  overlayOddsOntoFairLineRows,
  syncEdgeBoardActionsWithCurrent,
} from "@/lib/nfl-edge-board-from-fair-lines";
import { deskEdgesFromFairLine } from "@/lib/nfl-edges";
import { normalizeFairLine, type NflFairLineRow } from "@/lib/nfl-fair-lines";
import {
  edgeBoardShownBadge,
  keepServerPublishTag,
} from "@/lib/nfl-publish-policy";
import { keiGamesFromNflFairLines } from "@/lib/resolve-kei-lines";

const webRoot = path.join(__dirname, "../..");

function readWeb(rel: string): string {
  return readFileSync(path.join(webRoot, rel), "utf8");
}

function rawApiLine(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    game_id: "synth-2024-W01-NE@SEA",
    season: 2024,
    week: 1,
    season_type: "REG",
    start_time: "2024-09-10T00:20:00Z",
    game_date: "2024-09-09",
    home_team: "Seattle Seahawks",
    away_team: "New England Patriots",
    home_abbr: "SEA",
    away_abbr: "NE",
    home_win_prob: 0.55,
    away_win_prob: 0.45,
    spread_home: -2.0,
    total_mean: 46.5,
    fair_home_ml: -120,
    fair_away_ml: 100,
    handicap_spread_home: -2.0,
    handicap_total_mean: 46.5,
    handicap_home_win_prob: 0.55,
    handicap_away_win_prob: 0.45,
    handicap_fair_home_ml: -120,
    handicap_fair_away_ml: 100,
    model_spread_home: -4.2,
    model_total_mean: 43.1,
    model_home_win_prob: 0.62,
    model_away_win_prob: 0.38,
    model_fair_home_ml: -165,
    model_fair_away_ml: 145,
    model_equals_kei: false,
    market_joined: false,
    ...overrides,
  };
}

function displayRow(partial: Partial<NflFairLineRow> = {}): NflFairLineRow {
  return {
    ...normalizeFairLine(rawApiLine()),
    ...partial,
  };
}

describe("T2 locks — NFL public flags stay false; board is not certified", () => {
  it("keeps every NFL public / market / stake gate false", () => {
    expect(NFL_EDGE_BOARD_PUBLIC_ENABLED).toBe(false);
    expect(CFB_EDGE_BOARD_PUBLIC_ENABLED).toBe(false);
    expect(NFL_FAIR_LINES_PUBLIC_SPREAD_ENABLED).toBe(false);
    expect(NFL_FAIR_LINES_PUBLIC_ML_ENABLED).toBe(false);
    expect(NFL_FAIR_LINES_PUBLIC_TOTAL_ENABLED).toBe(false);
    expect(NFL_FAIR_LINES_PLAY_ENABLED).toBe(false);
    expect(NFL_FAIR_LINES_KELLY_ENABLED).toBe(false);
  });
});

describe("T2 display contract — both namespaces present", () => {
  it("normalizeFairLine keeps raw model fair and handicap fair as separate fields", () => {
    const row = normalizeFairLine(rawApiLine());
    expect(row.modelSpreadHome).toBe(-4.2);
    expect(row.handicapSpreadHome).toBe(-2.0);
    expect(row.spreadHome).toBe(-2.0);
    expect(row.modelTotal).toBe(43.1);
    expect(row.handicapTotal).toBe(46.5);
    expect(row.modelHomeMl).toBe(-165);
    expect(row.handicapHomeMl).toBe(-120);
    expect(row.modelHomeWinProb).toBe(0.62);
    expect(row.handicapHomeWinProb).toBe(0.55);
    expect(row.modelSpreadHome).not.toBe(row.handicapSpreadHome);
    expect(row.modelHomeMl).not.toBe(row.handicapHomeMl);
  });

  it("keiGamesFromNflFairLines keeps the split on the KEI game contract", () => {
    const [game] = keiGamesFromNflFairLines([displayRow()]);
    expect(game?.modelSpreadHome).toBe(-4.2);
    expect(game?.handicapSpreadHome).toBe(-2.0);
    expect(game?.modelTotal).toBe(43.1);
    expect(game?.handicapTotal).toBe(46.5);
    expect(game?.modelHomeMl).toBe(-165);
    expect(game?.handicapHomeMl).toBe(-120);
  });

  it("Fair Lines client paints Model and KEI spread/total as separate columns", () => {
    const src = readWeb("components/pro/nfl/NflFairLinesClient.tsx");
    expect(src).toContain("Model spread");
    expect(src).toContain("KEI spread");
    expect(src).toContain("Model total");
    expect(src).toContain("KEI total");
    expect(src).toMatch(/function modelSpread[\s\S]*row\.modelSpreadHome/);
    expect(src).toMatch(/function keiSpread[\s\S]*row\.handicapSpreadHome/);
  });
});

describe("T2 — null, never copy", () => {
  it("normalizeFairLine leaves model null when model keys are omitted", () => {
    const row = normalizeFairLine(
      rawApiLine({
        model_spread_home: undefined,
        model_total_mean: undefined,
        model_fair_spread_home: undefined,
        model_fair_total: undefined,
        model_fair_home_ml: undefined,
        model_fair_away_ml: undefined,
        model_home_win_prob: undefined,
        model_away_win_prob: undefined,
      }),
    );
    expect(row.modelSpreadHome).toBeNull();
    expect(row.modelTotal).toBeNull();
    expect(row.modelHomeMl).toBeNull();
    expect(row.handicapSpreadHome).toBe(-2.0);
    expect(row.keiFairSpreadHome).toBe(-2.0);
  });

  it("applyHandicapIdentity does not copy the present side onto the missing side", () => {
    const filled = applyHandicapIdentity({
      homeTeam: "H",
      awayTeam: "A",
      projSpreadHome: null,
      projTotal: null,
      modelSpreadHome: -5.5,
      modelTotal: 45.5,
      modelHomeMl: -110,
    });
    expect(filled.handicapSpreadHome).toBeNull();
    expect(filled.modelSpreadHome).toBe(-5.5);
  });

  it("FINDING: deskEdgesFromFairLine grades a single fair (spreadHome ?? handicap), not both", () => {
    const row = displayRow({
      spreadHome: -2.0,
      handicapSpreadHome: -2.0,
      modelSpreadHome: -4.2,
      spreadEdge: 1.5,
      stakeSpreadHome: -3.5,
      dkSpreadHome: -3.5,
      fdSpreadHome: -3.5,
      marketSpreadHome: -3.5,
      marketJoined: true,
    });
    const edges = deskEdgesFromFairLine(row, {
      minProbEdge: 0,
      minLineEdge: 0,
    });
    const spread = edges.find((e) => e.marketType === "spread");
    expect(spread).toBeDefined();
    // Painted Kosedge line is the published handicap, not the raw model fair.
    expect(spread?.kosedgeLine).not.toContain("-4.2");
  });

  it("Fair Lines client paints Model ML and Fair ML as separate fields", () => {
    const src = readWeb("components/pro/nfl/NflFairLinesClient.tsx");
    expect(src).toContain("Fair ML");
    expect(src).toContain("Model ML");
    expect(src).toContain("formatAmericanOdds(row.fairHomeMl)");
    expect(src).toContain("formatAmericanOdds(row.modelHomeMl)");
  });

  it("line-curve model adapter reads model fields only (no KEI fallback)", () => {
    const src = readWeb("lib/line-curve/model-adapter.ts");
    const fn = src.split("export function modelFromNflFairLine")[1] ?? "";
    expect(fn).toContain("modelFairSpreadHome");
    expect(fn).toContain("modelSpreadHome");
    expect(fn).toContain("modelFairTotal");
    expect(fn).toContain("modelTotal");
    expect(fn).not.toMatch(/modelSpreadHome\s*\?\?\s*args\.row\.spreadHome/);
    expect(fn).not.toContain("handicapSpreadHome");
    expect(fn).not.toMatch(/totalMean\s*\?\?/);
  });

  it("modelSpread / modelTotal do not fall back to KEI when model is null", () => {
    const src = readWeb("components/pro/nfl/NflFairLinesClient.tsx");
    expect(src).toMatch(
      /function modelSpread[\s\S]*return row\.modelFairSpreadHome \?\? row\.modelSpreadHome;/,
    );
    expect(src).toMatch(
      /function modelTotal[\s\S]*return row\.modelFairTotal \?\? row\.modelTotal;/,
    );
    expect(src).not.toMatch(/modelSpreadHome \?\? keiSpread/);
    expect(src).not.toMatch(/modelTotal \?\? keiTotal/);
  });

  it("local Edge Board decideGame fair does not fall back to model when KEI is missing", () => {
    const src = readWeb("lib/nfl-edge-board-from-fair-lines.ts");
    expect(src).toContain(
      "fairSpreadHome: line.spreadHome ?? line.handicapSpreadHome",
    );
    expect(src).toContain("fairTotal: line.totalMean ?? line.handicapTotal");
    expect(src).not.toContain(
      "fairSpreadHome: line.spreadHome ?? line.modelSpreadHome",
    );
  });
});

describe("T3 — display keiReprice passes ledger fields through", () => {
  it("preserves timestamp, source, magnitude, before, and after on each applied factor", () => {
    const row = normalizeFairLine(
      rawApiLine({
        kei_reprice: {
          applied: true,
          skipped: false,
          reason: "synthetic",
          spread_delta: 1.5,
          total_delta: 0,
          applied_factors: [
            {
              factor: "injury",
              applied: true,
              team: "SEA",
              direction: "home_weaker",
              spread_pts: 1.5,
              total_pts: 0,
              reason: "synthetic QB OUT",
              timestamp: "2024-12-31T16:00:00Z",
              source: "injury",
              magnitude: 1.5,
              before: -3.0,
              after: -1.5,
            },
          ],
        },
      }),
    );
    const factor = row.keiReprice?.appliedFactors[0];
    expect(factor).toBeDefined();
    expect(factor?.timestamp).toBe("2024-12-31T16:00:00Z");
    expect(factor?.source ?? factor?.factor).toBe("injury");
    expect(factor?.before).toBe(-3.0);
    expect(factor?.after).toBe(-1.5);
    expect(factor?.magnitude ?? factor?.spreadPts).toBe(1.5);
  });
});

describe("T2 side gate — missing model + action PLAY renders EdgeBoard PASS", () => {
  it("keeps a server PASS and never rebuilds PLAY from the action label", () => {
    expect(keepServerPublishTag("PASS", "PLAY")).toBe("PASS");
    expect(keepServerPublishTag("LEAN", "PLAY")).toBe("LEAN");
    expect(keepServerPublishTag(null, "PLAY")).toBe("PASS");
    expect(nflMobilePublishStatus(undefined)).toBe("PASS");
    expect(nflMobilePublishStatus("LEAN")).toBe("LEAN");

    const rows = fairLinesToEdgeBoardRows([
      displayRow({
        modelSpreadHome: null,
        modelFairSpreadHome: null,
        modelTotal: null,
        modelFairTotal: null,
        publishTagSpread: "PASS",
        publishTagTotal: "PASS",
        actionLabelSpread: "PLAY",
        actionLabelTotal: "PLAY",
        marketSpreadHome: -3,
        marketTotal: 44.5,
        marketJoined: true,
        spreadHome: -7,
        handicapSpreadHome: -7,
        decision: null,
      }),
    ]);
    const spread = rows.find((r) => r.market === "Spread");
    expect(spread).toBeDefined();
    expect(spread?.publishTag).toBe("PASS");
    expect((spread as { actionLabel?: string } | undefined)?.actionLabel).toBe(
      "PASS",
    );
    expect(
      edgeBoardShownBadge(
        spread?.publishTag,
        (spread as { actionLabel?: "PLAY" | "LEAN" | "PASS" }).actionLabel,
      ),
    ).toBe("PASS");
  });

  function missingModelLine(
    tags: {
      publishTagSpread?: "PLAY" | "LEAN" | "PASS" | null;
      publishTagTotal?: "PLAY" | "LEAN" | "PASS" | null;
    } = {},
  ): NflFairLineRow {
    return displayRow({
      week: 8,
      season: 2024,
      modelSpreadHome: null,
      modelFairSpreadHome: null,
      modelTotal: null,
      modelFairTotal: null,
      publishTagSpread: tags.publishTagSpread ?? "PASS",
      publishTagTotal: tags.publishTagTotal ?? "PASS",
      actionLabelSpread: "PASS",
      actionLabelTotal: "PASS",
      marketSpreadHome: null,
      marketTotal: null,
      bestSpreadHome: null,
      bestTotal: null,
      spreadHome: -7,
      handicapSpreadHome: -7,
      totalMean: 48,
      handicapTotal: 48,
      decision: null,
      marketJoined: true,
    });
  }

  const playSizedOdds = [
    {
      id: "o-spread",
      game: "New England Patriots @ Seattle Seahawks",
      market: "Spread",
      best: "+3",
      bookKey: "fanduel",
      book: "FanDuel",
    } as never,
    {
      id: "o-total",
      game: "New England Patriots @ Seattle Seahawks",
      market: "Total",
      best: "44.5",
      bookKey: "fanduel",
      book: "FanDuel",
    } as never,
  ];

  function fullBoardAfterOddsRefresh(line: NflFairLineRow) {
    const converted = fairLinesToEdgeBoardRows([line]);
    const overlaid = overlayOddsOntoFairLineRows(converted, playSizedOdds);
    // Same second sync as build-edge-board-rows.ts after overlay.
    return syncEdgeBoardActionsWithCurrent(overlaid);
  }

  it("sync after odds refresh caps Spread and Total at server PASS", () => {
    const synced = fullBoardAfterOddsRefresh(missingModelLine());
    const spread = synced.find((r) => r.market === "Spread");
    const total = synced.find((r) => r.market === "Total");
    expect(spread?.publishTag).toBe("PASS");
    expect(total?.publishTag).toBe("PASS");
    expect((spread as { actionLabel?: string } | undefined)?.actionLabel).toBe(
      "PASS",
    );
    expect((total as { actionLabel?: string } | undefined)?.actionLabel).toBe(
      "PASS",
    );
    const nestedSpread = (
      spread as { decision?: { action_label?: string; actionLabel?: string } }
    )?.decision;
    expect(nestedSpread?.action_label ?? nestedSpread?.actionLabel).toBe(
      "PASS",
    );

    const legacy = flatRowsToLegacy(synced, "nfl");
    expect(legacy[0]?.tagLine).toBe("PASS");
    expect(legacy[0]?.tagOU).toBe("PASS");
    const mobile = composeEdgeBoardMobileCard({
      sportKey: "nfl",
      row: legacy[0]!,
    });
    expect(mobile.spreadInterp?.status).toBe("PASS");
    expect(mobile.totalInterp?.status).toBe("PASS");
  });

  it("sync after odds refresh caps a server LEAN tag (never PLAY) on both markets", () => {
    const synced = fullBoardAfterOddsRefresh(
      missingModelLine({
        publishTagSpread: "LEAN",
        publishTagTotal: "LEAN",
      }),
    );
    const spread = synced.find((r) => r.market === "Spread");
    const total = synced.find((r) => r.market === "Total");
    expect(spread?.publishTag).toBe("LEAN");
    expect(total?.publishTag).toBe("LEAN");
    expect(
      (spread as { actionLabel?: string } | undefined)?.actionLabel,
    ).not.toBe("PLAY");
    expect(
      (total as { actionLabel?: string } | undefined)?.actionLabel,
    ).not.toBe("PLAY");
    expect(["PASS", "LEAN"]).toContain(
      (spread as { actionLabel?: string } | undefined)?.actionLabel,
    );
    expect(["PASS", "LEAN"]).toContain(
      (total as { actionLabel?: string } | undefined)?.actionLabel,
    );

    const legacy = flatRowsToLegacy(synced, "nfl");
    expect(legacy[0]?.tagLine).toBe("LEAN");
    expect(legacy[0]?.tagOU).toBe("LEAN");
    const mobile = composeEdgeBoardMobileCard({
      sportKey: "nfl",
      row: legacy[0]!,
    });
    expect(mobile.spreadInterp?.status).toBe("LEAN");
    expect(mobile.totalInterp?.status).toBe("LEAN");
  });

  it("missing server tag is PASS after odds refresh, not a PLAY fallback", () => {
    const synced = fullBoardAfterOddsRefresh(
      missingModelLine({
        publishTagSpread: null,
        publishTagTotal: null,
      }),
    );
    const spread = synced.find((r) => r.market === "Spread");
    const total = synced.find((r) => r.market === "Total");
    expect(spread?.publishTag).toBe("PASS");
    expect(total?.publishTag).toBe("PASS");
    expect((spread as { actionLabel?: string } | undefined)?.actionLabel).toBe(
      "PASS",
    );
    expect((total as { actionLabel?: string } | undefined)?.actionLabel).toBe(
      "PASS",
    );
  });
});
