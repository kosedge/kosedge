import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  applyNflFailClosedToBoardRows,
  assembleNflFailClosedBoardRows,
  evaluateNflAssembleFailClosed,
  presentNflFailClosedFairLines,
  sealNflFailClosedGate,
} from "@/lib/nfl-assemble-fail-closed";
import { deskEdgesFromFairLine } from "@/lib/nfl-edges";
import {
  T6_BOOK,
  T6_FAIL_CLOSED_CONTRACT,
  T6_GAME_ID,
  T6_MODEL_VERSION,
  t6AssembleView,
  t6Canon,
  t6GoldenPaints,
  t6GoldenRow,
  t6UngatedBoardRows,
} from "./nfl-t6-fail-closed-fixtures";

const webRoot = path.join(__dirname, "../..");

function readWeb(rel: string): string {
  return readFileSync(path.join(webRoot, rel), "utf8");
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
        T6_FAIL_CLOSED_CONTRACT,
      ),
    ).not.toThrow();
    const gate = evaluateNflAssembleFailClosed(
      nanRow as Record<string, unknown>,
      T6_FAIL_CLOSED_CONTRACT,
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
      T6_FAIL_CLOSED_CONTRACT,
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
        T6_FAIL_CLOSED_CONTRACT,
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
    expect(T6_FAIL_CLOSED_CONTRACT.expectedGameId).toBe(T6_GAME_ID);
    expect(T6_FAIL_CLOSED_CONTRACT.expectedModelVersion).toBe(T6_MODEL_VERSION);
    expect(T6_BOOK).toBe("draftkings");
  });

  it("valid synthetic input is byte-identical gated vs ungated", () => {
    const row = t6GoldenRow();
    const ungatedBoard = t6UngatedBoardRows(row);
    const gatedBoard = assembleNflFailClosedBoardRows([row], {
      oddsAsOf:
        typeof row.oddsCapturedAt === "string" ? row.oddsCapturedAt : null,
      oddsOverlay: [],
      contract: T6_FAIL_CLOSED_CONTRACT,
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
      failClosed: T6_FAIL_CLOSED_CONTRACT,
    });
    expect(t6Canon(gatedDesk)).toBe(t6Canon(ungatedDesk));

    const gatedFair = presentNflFailClosedFairLines([row], {
      contract: T6_FAIL_CLOSED_CONTRACT,
    });
    expect(t6Canon(gatedFair)).toBe(t6Canon([row]));
  });
});

describe("T6 fail-closed is wired at production entrypoints", () => {
  it("assembleNflEdgeBoardRows applies the gate after convert", () => {
    const src = readWeb("lib/build-edge-board-rows.ts");
    expect(src).toContain("applyNflFailClosedFromFairLines");
    expect(src).toContain("applyNflFailClosedToAssembledBoard");
    expect(src).toContain("nflFailClosedProductionContract");
  });

  it("assemble / today / fair-lines / edges-desk routes hit the gate", () => {
    const assemble = readWeb("app/api/edge-board/[sport]/assemble/route.ts");
    expect(assemble).toContain("applyNflFailClosedToAssembledBoard");
    expect(assemble).toContain("loadAssembledEdgeBoardRows");

    const today = readWeb("app/api/edge-board/[sport]/today/route.ts");
    expect(today).toContain("assembleEdgeBoardRows");

    const fair = readWeb("app/api/nfl/fair-lines/route.ts");
    expect(fair).toContain("presentNflFailClosedFairLines");
    expect(fair).toContain("fetchNflFairLines");

    const desk = readWeb("app/api/nfl/edges-desk/route.ts");
    expect(desk).toContain("fetchNflEdgesDesk");

    const deskLib = readWeb("lib/nfl-edges.ts");
    expect(deskLib).toContain("failClosed: nflFailClosedProductionContract");
    expect(deskLib).toContain("applyNflFailClosedToDeskEdges");
  });
});
