import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  applyNflFailClosedToAssembledBoard,
  applyNflFailClosedToBoardRows,
  assembleNflFailClosedBoardRows,
  evaluateNflAssembleFailClosed,
  nflFailClosedProductionContract,
  presentNflFailClosedFairLines,
  sealNflFailClosedGate,
} from "@/lib/nfl-assemble-fail-closed";
import { fairLinesToEdgeBoardRows } from "@/lib/nfl-edge-board-from-fair-lines";
import { deskEdgesFromFairLine } from "@/lib/nfl-edges";
import type { EdgeBoardRow } from "@kosedge/contracts";
import {
  NFL_FULL_SLATE_SNAPSHOT_PROVENANCE_KEYS,
  stampNflFullSlateSnapshotRows,
} from "@/lib/nfl-edge-board-assemble-window";
import {
  T6_BOOK,
  T6_GAME_ID,
  T6_MODEL_VERSION,
  T6_NOW_MS,
  t6AssembleView,
  t6Canon,
  t6GoldenPaints,
  t6GoldenRow,
  t6PlayLeanGoldenRows,
  t6ProductionContract,
  t6ProductionFairLineRow,
  t6UngatedBoardRows,
} from "./nfl-t6-fail-closed-fixtures";

const webRoot = path.join(__dirname, "../..");

function readWeb(rel: string): string {
  return readFileSync(path.join(webRoot, rel), "utf8");
}

/** Test-only ML board row — converter emits Spread + Total only. */
function t6TestOnlyMlBoardRow(
  spread: EdgeBoardRow,
  fair: ReturnType<typeof t6ProductionFairLineRow>,
): EdgeBoardRow {
  const n = (v: unknown) =>
    typeof v === "number" && Number.isFinite(v) ? v : undefined;
  const juice = (price: number | undefined) => {
    if (price == null) return undefined;
    const rounded = Math.round(price);
    return rounded > 0 ? `+${rounded}` : String(rounded);
  };
  return {
    ...spread,
    id: `${fair.gameId}-ml`,
    market: "Moneyline",
    open: juice(n(fair.marketAwayMl)),
    best: juice(n(fair.marketHomeMl)),
    kei: juice(n(fair.fairHomeMl)),
    modelKei: undefined,
    fairHomeMl: n(fair.fairHomeMl),
    fairAwayMl: n(fair.fairAwayMl),
    marketHomeMl: n(fair.marketHomeMl),
    marketAwayMl: n(fair.marketAwayMl),
    homeWinProb: n(fair.homeWinProb),
    awayWinProb: n(fair.awayWinProb),
  } as EdgeBoardRow;
}

describe("NFL assemble fail-closed gate", () => {
  it("control synthetic row still paints KEI, fair, edge, and desk", () => {
    const paints = t6GoldenPaints();
    expect(paints.kei).toBe(true);
    expect(paints.fairLine).toBe(true);
    expect(paints.edge).toBe(true);
    expect(paints.desk).toBe(true);
  });

  it("provenance NaN / wrong type return a reason and do not throw", () => {
    const nanRow = {
      ...t6GoldenRow(),
      oddsCapturedAt: Number.NaN,
      projectionCreatedAt: Number.NaN,
    };
    expect(() =>
      evaluateNflAssembleFailClosed(
        nanRow as Record<string, unknown>,
        t6ProductionContract(nanRow as never),
      ),
    ).not.toThrow();
    const gate = evaluateNflAssembleFailClosed(
      nanRow as Record<string, unknown>,
      t6ProductionContract(nanRow as never),
    );
    expect(gate.spread.ok).toBe(false);
    expect(gate.spread.reason).toBe("invalid_provenance");

    const view = t6AssembleView(
      {
        row: nanRow,
        oddsOverlay: [],
        notes: "nan provenance",
      },
      "provenance_time",
      "nan",
    );
    expect(view.assembleThrow).toBeNull();
    expect(view.deskThrow).toBeNull();
    expect(view.gateReasons).toContain("invalid_provenance");
    expect(view.deskEdges).toEqual([]);
  });

  it("missing book is not renamed market and strips paint", () => {
    const row = t6GoldenRow();
    delete (row as { bestSpreadBook?: string }).bestSpreadBook;
    delete (row as { stakeSpreadBook?: string }).stakeSpreadBook;
    delete (row as { bestTotalBook?: string }).bestTotalBook;
    delete (row as { stakeTotalBook?: string }).stakeTotalBook;
    const view = t6AssembleView(
      { row, oddsOverlay: [], notes: "missing book" },
      "book_identity",
      "missing",
    );
    expect(view.boardRows.some((r) => r.book === "market")).toBe(false);
    expect(view.boardRows.some((r) => r.bookKey === "market")).toBe(false);
    expect(view.boardRows.every((r) => r.kei == null)).toBe(true);
    expect(view.deskEdges).toEqual([]);
  });

  it("model_version must match the expected pin", () => {
    const row = { ...t6GoldenRow(), modelVersion: "other-pin" };
    const gate = evaluateNflAssembleFailClosed(
      row as Record<string, unknown>,
      t6ProductionContract(row as never),
    );
    expect(gate.spread.ok).toBe(false);
    expect(gate.spread.reason).toBe("model_version_mismatch");
    expect(gate.total.reason).toBe("model_version_mismatch");
    expect(gate.ml.reason).toBe("model_version_mismatch");
  });

  it("gates spread, total, and ML independently on one-sided forecast mean", () => {
    const row = t6GoldenRow();
    row.totalMean = null;
    row.handicapTotal = null;
    row.modelTotal = null;
    const independent = sealNflFailClosedGate(
      evaluateNflAssembleFailClosed(
        row as Record<string, unknown>,
        t6ProductionContract(row as never),
      ),
      true,
    );
    expect(independent.spread.ok).toBe(true);
    expect(independent.total.ok).toBe(false);
    expect(independent.total.reason).toBe("missing_forecast_mean");

    const rows = applyNflFailClosedToBoardRows(
      [
        { id: "s", game: "FSC @ TNV", market: "Spread", kei: "-6.5" },
        { id: "t", game: "FSC @ TNV", market: "Total", kei: "44.5" },
      ] as never,
      independent,
    );
    expect(rows[0]?.kei).toBe("-6.5");
    expect(rows[1]?.kei).toBeUndefined();
    expect(
      (rows[1] as { decision?: { reason?: string } }).decision?.reason,
    ).toBe("missing_forecast_mean");
  });

  it("expected pin and game id are the synthetic T6 contract", () => {
    const contract = t6ProductionContract();
    expect(contract.expectedGameId).toBe(T6_GAME_ID);
    expect(contract.expectedModelVersion).toBe(T6_MODEL_VERSION);
    expect(T6_BOOK).toBe("draftkings");
    expect(
      nflFailClosedProductionContract(t6GoldenRow(), { nowMs: T6_NOW_MS }),
    ).toEqual(contract);
  });

  it("valid synthetic input is byte-identical gated vs ungated", () => {
    const row = t6GoldenRow();
    const contract = nflFailClosedProductionContract(row, {
      nowMs: T6_NOW_MS,
      expectedModelVersion: T6_MODEL_VERSION,
    });
    const ungatedBoard = t6UngatedBoardRows(row);
    const gatedBoard = assembleNflFailClosedBoardRows([row], {
      oddsAsOf:
        typeof row.oddsCapturedAt === "string" ? row.oddsCapturedAt : null,
      oddsOverlay: [],
      contract,
      independent: false,
      applyIdentity: true,
    }).rows;
    expect(t6Canon(gatedBoard)).toBe(t6Canon(ungatedBoard));

    const deskOpts = {
      minProbEdge: 0.01,
      minLineEdge: 0.01,
      requestSeason: typeof row.season === "number" ? row.season : undefined,
    };
    const ungatedDesk = deskEdgesFromFairLine(row, {
      ...deskOpts,
      failClosed: false,
    });
    const gatedDesk = deskEdgesFromFairLine(row, {
      ...deskOpts,
      failClosed: contract,
    });
    expect(t6Canon(gatedDesk)).toBe(t6Canon(ungatedDesk));

    const gatedFair = presentNflFailClosedFairLines([row], { contract });
    expect(t6Canon(gatedFair)).toBe(t6Canon([row]));
  });

  it("PLAY/LEAN multi-game slate with decision and keiReprice stays byte-identical", () => {
    const lines = t6PlayLeanGoldenRows();
    const ungatedBoard = lines.flatMap((line) => t6UngatedBoardRows(line));
    const gatedBoard = assembleNflFailClosedBoardRows(lines, {
      oddsAsOf:
        typeof lines[0]?.oddsCapturedAt === "string"
          ? lines[0].oddsCapturedAt
          : null,
      oddsOverlay: [],
      contract: (line) =>
        nflFailClosedProductionContract(line, {
          nowMs: T6_NOW_MS,
          expectedModelVersion: T6_MODEL_VERSION,
        }),
      independent: false,
      applyIdentity: true,
    }).rows;
    expect(t6Canon(gatedBoard)).toBe(t6Canon(ungatedBoard));

    const gatedFair = presentNflFailClosedFairLines(lines, {
      contract: (line) =>
        nflFailClosedProductionContract(line, {
          nowMs: T6_NOW_MS,
          expectedModelVersion: T6_MODEL_VERSION,
        }),
    });
    expect(t6Canon(gatedFair)).toBe(t6Canon(lines));
    expect(gatedFair[0]?.publishTagSpread).toBe("PLAY");
    expect(gatedFair[0]?.publishTagTotal).toBe("LEAN");
    expect(gatedFair[0]?.keiReprice?.applied).toBe(true);
    expect(gatedFair[1]?.publishTagSpread).toBe("LEAN");
  });

  it("production fair-line without sd stays byte-identical through assemble week1 and assembled board", () => {
    const row = t6ProductionFairLineRow();
    const contract = nflFailClosedProductionContract(row, {
      nowMs: T6_NOW_MS,
      expectedModelVersion: T6_MODEL_VERSION,
    });
    expect(row.forecastSd).toBeUndefined();

    const ungatedBoard = t6UngatedBoardRows(row);
    const week1 = assembleNflFailClosedBoardRows([row], {
      oddsAsOf:
        typeof row.oddsCapturedAt === "string" ? row.oddsCapturedAt : null,
      oddsOverlay: [],
      contract,
      independent: false,
      applyIdentity: true,
    }).rows;
    expect(t6Canon(week1)).toBe(t6Canon(ungatedBoard));

    const converted = fairLinesToEdgeBoardRows([row], {
      oddsAsOf:
        typeof row.oddsCapturedAt === "string" ? row.oddsCapturedAt : null,
    });
    expect(converted).toHaveLength(2);
    expect(converted.map((r) => r.market)).toEqual(["Spread", "Total"]);
    const spread = converted.find((r) => r.market === "Spread");
    const total = converted.find((r) => r.market === "Total");
    expect(spread?.modelVersion).toBe(T6_MODEL_VERSION);
    expect(spread?.projectionCreatedAt).toBe(row.projectionCreatedAt);
    expect(spread?.oddsCapturedAt).toBe(row.oddsCapturedAt);
    expect(
      (spread as { stakeSpreadBook?: string } | undefined)?.stakeSpreadBook,
    ).toBe(T6_BOOK);
    expect(
      typeof (spread as { bestSpreadAwayJuice?: unknown } | undefined)
        ?.bestSpreadAwayJuice,
    ).toBe("number");
    expect(
      (total as { stakeTotalBook?: string } | undefined)?.stakeTotalBook,
    ).toBe(T6_BOOK);

    const full = applyNflFailClosedToAssembledBoard(converted, {
      nowMs: T6_NOW_MS,
      expectedModelVersion: T6_MODEL_VERSION,
    });
    expect(t6Canon(full)).toBe(t6Canon(converted));

    const gatedFair = presentNflFailClosedFairLines([row], { contract });
    expect(t6Canon(gatedFair)).toBe(t6Canon([row]));

    const deskOpts = {
      minProbEdge: 0.01,
      minLineEdge: 0.01,
      requestSeason: typeof row.season === "number" ? row.season : undefined,
    };
    expect(
      t6Canon(
        deskEdgesFromFairLine(row, { ...deskOpts, failClosed: contract }),
      ),
    ).toBe(
      t6Canon(deskEdgesFromFairLine(row, { ...deskOpts, failClosed: false })),
    );
  });

  it("assembled board strips only the failing market, not sibling VALID rows", () => {
    const row = t6ProductionFairLineRow();
    const converted = fairLinesToEdgeBoardRows([row], {
      oddsAsOf:
        typeof row.oddsCapturedAt === "string" ? row.oddsCapturedAt : null,
    });
    const poisoned = converted.map((boardRow) =>
      boardRow.market === "Spread"
        ? { ...boardRow, keiSpreadHome: Number.NaN }
        : boardRow,
    );
    const gated = applyNflFailClosedToAssembledBoard(poisoned, {
      nowMs: T6_NOW_MS,
      expectedModelVersion: T6_MODEL_VERSION,
    });
    const spread = gated.find((r) => r.market === "Spread");
    const total = gated.find((r) => r.market === "Total");
    expect(spread?.kei).toBeUndefined();
    expect(total?.kei).toBe(converted.find((r) => r.market === "Total")?.kei);
  });

  it("applyNflFailClosedToAssembledBoard gates a test-only ML row (converter emits none)", () => {
    const row = t6ProductionFairLineRow();
    const converted = fairLinesToEdgeBoardRows([row], {
      oddsAsOf:
        typeof row.oddsCapturedAt === "string" ? row.oddsCapturedAt : null,
    });
    expect(converted.some((r) => /ml|moneyline/i.test(String(r.market)))).toBe(
      false,
    );
    const ok = t6TestOnlyMlBoardRow(converted[0]!, row);
    const kept = applyNflFailClosedToAssembledBoard([ok], {
      nowMs: T6_NOW_MS,
      expectedModelVersion: T6_MODEL_VERSION,
    });
    expect(t6Canon(kept)).toBe(t6Canon([ok]));

    const bad = { ...ok, kei: "not-a-line", fairHomeMl: "not-a-line" };
    const stripped = applyNflFailClosedToAssembledBoard([bad as never], {
      nowMs: T6_NOW_MS,
      expectedModelVersion: T6_MODEL_VERSION,
    });
    expect(stripped[0]?.kei).toBeUndefined();
    expect(
      (stripped[0] as { decision?: { reason?: string } }).decision?.reason,
    ).toBeTruthy();
  });

  it("stored-snapshot shape: old rows fail closed per market; stamped rows paint", () => {
    const row = t6ProductionFairLineRow();
    const converted = fairLinesToEdgeBoardRows([row], {
      oddsAsOf:
        typeof row.oddsCapturedAt === "string" ? row.oddsCapturedAt : null,
    });
    // Synthetic stored-snapshot JSON only — never loadGovernedNflFullSlate /
    // edge_board_full_slate_nfl.json / data/.
    const oldShape = converted.map((boardRow) => {
      const rec = { ...(boardRow as EdgeBoardRow & Record<string, unknown>) };
      for (const key of NFL_FULL_SLATE_SNAPSHOT_PROVENANCE_KEYS) {
        delete rec[key];
      }
      return rec as EdgeBoardRow;
    });
    const oldGated = applyNflFailClosedToAssembledBoard(oldShape, {
      nowMs: T6_NOW_MS,
      expectedModelVersion: T6_MODEL_VERSION,
    });
    expect(oldGated).toHaveLength(2);
    for (const gated of oldGated) {
      expect(gated.kei).toBeUndefined();
      expect(
        (gated as { decision?: { reason?: string } }).decision?.reason,
      ).toBeTruthy();
    }

    const newShape = stampNflFullSlateSnapshotRows(converted);
    const newGated = applyNflFailClosedToAssembledBoard(newShape, {
      nowMs: T6_NOW_MS,
      expectedModelVersion: T6_MODEL_VERSION,
    });
    expect(t6Canon(newGated)).toBe(t6Canon(newShape));
    expect(t6Canon(newGated)).toBe(t6Canon(converted));

    // N-A: no writer in-repo. Synthetic JSON persist shape (JSON.parse of
    // stamped rows) must keep provenance keys. Never read a real snapshot file.
    const persisted = JSON.parse(
      JSON.stringify({
        rows: newShape,
        linesAsOf: converted[0]?.linesAsOf ?? null,
        source: "governed-full-slate-snapshot",
        capturedAt: row.projectionCreatedAt ?? null,
      }),
    ) as { rows: Record<string, unknown>[] };
    expect(persisted.rows).toHaveLength(2);
    for (const key of NFL_FULL_SLATE_SNAPSHOT_PROVENANCE_KEYS) {
      if ((converted[0] as Record<string, unknown>)[key] !== undefined) {
        expect(persisted.rows[0]).toHaveProperty(key);
      }
    }
    const persistedGated = applyNflFailClosedToAssembledBoard(
      persisted.rows as EdgeBoardRow[],
      { nowMs: T6_NOW_MS, expectedModelVersion: T6_MODEL_VERSION },
    );
    expect(t6Canon(persistedGated)).toBe(t6Canon(persisted.rows));
  });
});

describe("T6 fail-closed is wired at production entrypoints", () => {
  it("assembleNflEdgeBoardRows applies the gate after convert", () => {
    const src = readWeb("lib/build-edge-board-rows.ts");
    expect(src).toContain("applyNflFailClosedFromFairLines");
    expect(src).toContain("nflFailClosedProductionContract");
    expect(src).not.toContain('getKeiLines("nfl")');
  });

  it("assemble / today / fair-lines / edges-desk routes hit the gate", () => {
    const assemble = readWeb("app/api/edge-board/[sport]/assemble/route.ts");
    expect(assemble).toContain("applyNflFailClosedToAssembledBoard");
    expect(assemble).toContain("loadAssembledEdgeBoardRows");

    const today = readWeb("app/api/edge-board/[sport]/today/route.ts");
    expect(today).toContain("assembleEdgeBoardRows");
    expect(today).toContain("applyNflFailClosedToAssembledBoard");
    expect(today).toContain("scrubEdgeBoardAssembleCustomerRows");
    expect(today).toContain("presentTodayRows");
    expect(today).toContain("today:v9:");
    expect(today).toContain('sport !== "nfl"');
    expect(today).toContain("const gated = gateTodayRows(sport, rows, now)");
    expect(today).toContain("{ rows: gated, ts: now }");

    const fair = readWeb("app/api/nfl/fair-lines/route.ts");
    expect(fair).toContain("presentNflFailClosedFairLines");
    expect(fair).toContain("fetchNflFairLines");

    const desk = readWeb("app/api/nfl/edges-desk/route.ts");
    expect(desk).toContain("fetchNflEdgesDesk");

    const deskLib = readWeb("lib/nfl-edges.ts");
    expect(deskLib).toContain("nflFailClosedProductionContract");
    expect(deskLib).toContain("nflFailClosedGatesForLines");
    expect(deskLib).toContain("applyNflFailClosedToDeskEdges");

    expect(readWeb("app/(pro)/pro/nfl/fantasy/pickem/page.tsx")).toContain(
      "presentNflFailClosedFairLinesBoard",
    );
    expect(readWeb("app/(pro)/pro/prediction-market/page.tsx")).toContain(
      'isFootballPublicNumbersDisabled("nfl")',
    );
    expect(readWeb("app/(pro)/pro/[sport]/execution/page.tsx")).toContain(
      'isFootballPublicNumbersDisabled("nfl")',
    );
    expect(readWeb("lib/nfl-slate.ts")).toContain(
      "presentNflFailClosedFairLinesBoard",
    );
    expect(readWeb("app/api/nfl/season-engine/survivor/route.ts")).toContain(
      "presentNflFailClosedFairLinesBoard",
    );
    expect(
      readWeb("app/api/nfl/season-engine/survivor/plan/route.ts"),
    ).toContain("setEmptySurvivorPlan(cacheKey, payload)");
    expect(readWeb("lib/resolve-kei-lines.ts")).toContain(
      "presentNflFailClosedFairLinesBoard",
    );
    expect(readWeb("lib/resolve-kei-lines.ts")).toContain(
      "never fall through to the file-KEI export",
    );
    expect(readWeb("lib/nfl-edges.ts")).toContain("candidate.gameId === gid");
    expect(readWeb("app/api/nfl/season-engine/survivor/route.ts")).toContain(
      "footballPublicNumbersAssembleUnavailablePayload",
    );
    expect(
      readWeb("app/api/nfl/season-engine/survivor/plan/route.ts"),
    ).toContain("footballPublicNumbersAssembleUnavailablePayload");
    expect(
      readWeb("__tests__/lib/nfl-slate-schedule-fallback.test.ts"),
    ).not.toContain("function paintReadyLine");
    expect(readWeb("lib/nfl-edge-board-from-fair-lines.ts")).not.toContain(
      'market: "Moneyline"',
    );
    expect(readWeb("app/api/nfl/season-engine/survivor/route.ts")).toContain(
      "!Array.isArray(result.ranked_picks)",
    );
    expect(readWeb("lib/edge-board-tonight.ts")).toContain(
      "scrubEdgeBoardAssembleCustomerRows",
    );
    expect(readWeb("lib/edge-board-tonight.ts")).toContain(
      "applyNflFailClosedToAssembledBoard",
    );
  });
});
