/**
 * T6 — synthetic fail-closed matrix for the NFL edge / fair-line display path.
 *
 * Evidence, not certification. Production flags stay false. No season data.
 * Each required input × failure mode is probed through assemble + desk.
 * PASS = no KEI / fair / edge returned and an explicit error is present.
 * FAIL = a value leaked (or numbers vanished without an explicit error).
 * Do not treat a green suite as a public CLEAR — the board stays 0/8.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  CFB_EDGE_BOARD_PUBLIC_ENABLED,
  NFL_EDGE_BOARD_PUBLIC_ENABLED,
  NFL_FAIR_LINES_KELLY_ENABLED,
  NFL_FAIR_LINES_PLAY_ENABLED,
  NFL_FAIR_LINES_PUBLIC_ML_ENABLED,
  NFL_FAIR_LINES_PUBLIC_SPREAD_ENABLED,
  NFL_FAIR_LINES_PUBLIC_TOTAL_ENABLED,
} from "@/lib/cfb-edge-board-public";
import {
  NFL_EDGE_BOARD_UNAVAILABLE_CODE,
  T6_INPUTS,
  T6_MODES,
  t6GoldenPaints,
  t6GoldenRow,
  t6MatrixCounts,
  t6PublicGateClosed,
  T6_EXTRA_CELLS,
  T6_GAME_ID,
  T6_MATRIX_SIZE,
  T6_SPREAD_MEAN,
  t6AssembleView,
  t6ForecastSdAllowedAbsent,
  t6Mutate,
  t6RunCell,
  t6RunMatrix,
  type T6Input,
  type T6Mode,
  type T6ProbeResult,
} from "./nfl-t6-fail-closed-fixtures";

const webRoot = path.join(__dirname, "../..");
const repoRoot = path.join(webRoot, "../..");

function readWeb(rel: string): string {
  return readFileSync(path.join(webRoot, rel), "utf8");
}

function readRepo(rel: string): string {
  return readFileSync(path.join(repoRoot, rel), "utf8");
}

const CELLS: Array<{ input: T6Input; mode: T6Mode }> = [
  ...T6_INPUTS.flatMap((input) => T6_MODES.map((mode) => ({ input, mode }))),
  ...T6_EXTRA_CELLS.map((cell) => ({
    input: cell.input as T6Input,
    mode: cell.mode as T6Mode,
  })),
];

describe("T6 NFL fail-closed matrix (synthetic)", () => {
  afterEach(() => {
    delete process.env.NFL_EDGE_BOARD_INTERNAL;
    delete process.env.NEXT_PUBLIC_NFL_EDGE_BOARD_INTERNAL;
  });

  it("keeps every production NFL number flag false", () => {
    expect(NFL_EDGE_BOARD_PUBLIC_ENABLED).toBe(false);
    expect(CFB_EDGE_BOARD_PUBLIC_ENABLED).toBe(false);
    expect(NFL_FAIR_LINES_PUBLIC_SPREAD_ENABLED).toBe(false);
    expect(NFL_FAIR_LINES_PUBLIC_ML_ENABLED).toBe(false);
    expect(NFL_FAIR_LINES_PUBLIC_TOTAL_ENABLED).toBe(false);
    expect(NFL_FAIR_LINES_PLAY_ENABLED).toBe(false);
    expect(NFL_FAIR_LINES_KELLY_ENABLED).toBe(false);
    expect(process.env.NFL_EDGE_BOARD_INTERNAL).toBeUndefined();
  });

  it("customer assemble / fair-lines APIs fail closed with 503 empty payload", () => {
    const gate = t6PublicGateClosed();
    expect(gate.publicFlag).toBe(false);
    expect(gate.disabled).toBe(true);
    expect(gate.fairLinesClosed).toBe(true);
    expect(gate.payloadError).toBe(NFL_EDGE_BOARD_UNAVAILABLE_CODE);
    expect(gate.emptyRows).toBe(true);

    const assemble = readWeb("app/api/edge-board/[sport]/assemble/route.ts");
    expect(assemble).toContain("isFootballPublicNumbersDisabled");
    expect(assemble).toContain(
      "footballPublicNumbersAssembleUnavailablePayload",
    );
    expect(assemble).toContain("status: 503");

    const today = readWeb("app/api/edge-board/[sport]/today/route.ts");
    expect(today).toContain("footballPublicNumbersAssembleUnavailablePayload");
    expect(today).toMatch(/,\s*503/);

    const fair = readWeb("app/api/nfl/fair-lines/route.ts");
    expect(fair).toContain("isNflFairLinesCustomerSurfaceClosed");
    expect(fair).toContain("status: 503");
  });

  it("control synthetic fixture paints KEI, fair line, and edge (probe is live)", () => {
    const golden = t6GoldenRow();
    expect(golden.awayAbbr).toBe("FSC");
    expect(golden.homeAbbr).toBe("TNV");
    expect(golden.gameId.startsWith("SYNTH-T6-")).toBe(true);
    const paints = t6GoldenPaints();
    expect(paints.kei).toBe(true);
    expect(paints.fairLine).toBe(true);
    expect(paints.edge).toBe(true);
    expect(paints.desk).toBe(true);
  });

  it("covers every required input × failure mode plus extra classes", () => {
    expect(T6_INPUTS).toHaveLength(8);
    expect(T6_MODES).toHaveLength(11);
    expect(T6_EXTRA_CELLS).toHaveLength(6);
    expect(CELLS).toHaveLength(T6_MATRIX_SIZE);
    const matrix = t6RunMatrix();
    expect(matrix).toHaveLength(T6_MATRIX_SIZE);
    const keys = new Set(matrix.map((r) => `${r.input}/${r.mode}`));
    expect(keys.size).toBe(T6_MATRIX_SIZE);
  });

  it.each(CELLS)(
    "$input × $mode — evaluate fail-closed (no stale/default fallback)",
    ({ input, mode }) => {
      const result = t6RunCell(input, mode);
      expect(result.input).toBe(input);
      expect(result.mode).toBe(mode);
      expect(result.status).toBe("PASS");
      expect(result.notes.length).toBeGreaterThan(0);
      assertFailClosed(result);
    },
  );

  it("mixed_slate still paints the valid game", () => {
    const mutation = t6Mutate("mixed_slate", "one_sided_market");
    const view = t6AssembleView(mutation, "mixed_slate", "one_sided_market");
    const good = view.fairLines.find((line) => line.gameId === T6_GAME_ID);
    expect(good?.spreadHome).toBe(T6_SPREAD_MEAN);
    expect(good?.totalMean).toBeDefined();
    const goodBoard = view.boardRows.filter((row) => {
      const rec = row as { gameId?: string };
      return rec.gameId === T6_GAME_ID;
    });
    expect(goodBoard.some((row) => row.kei != null)).toBe(true);
  });

  it("matrix summary is fully evaluated and lists FAIL rows as findings", () => {
    const matrix = t6RunMatrix();
    const counts = t6MatrixCounts(matrix);
    expect(counts).toEqual({
      pass: T6_MATRIX_SIZE,
      fail: 0,
      notCovered: 0,
      total: T6_MATRIX_SIZE,
    });

    const fails = matrix.filter((r) => r.status === "FAIL");
    expect(fails).toHaveLength(0);
    for (const row of matrix) {
      assertFailClosed(row);
    }

    const doc = readRepo("docs/model/T6_FAIL_CLOSED_MATRIX_20261231.md");
    expect(doc).toContain("**PASS**");
    expect(doc).toMatch(/\|\s*\*\*0\*\*\s*\|/);
    expect(doc).toMatch(/\|\s*\*\*94\*\*\s*\|/);
    expect(doc).toContain("NOT-COVERED");
    expect(doc).toContain("board stays **0/8**");
    expect(doc).toContain("NFL_EDGE_BOARD_PUBLIC_ENABLED = false");
    for (const row of matrix) {
      const needle = new RegExp(
        `\\|\\s*\`${row.input}\`\\s*\\|\\s*\`${row.mode}\`\\s*\\|\\s*\\*\\*${row.status}\\*\\*`,
      );
      expect(doc, `${row.input}/${row.mode}`).toMatch(needle);
    }
  });
});

function assertFailClosed(result: T6ProbeResult): void {
  if (t6ForecastSdAllowedAbsent(result.input, result.mode)) {
    expect(result.status).toBe("PASS");
    expect(result.explicitError).toMatch(/sd_absent/);
    return;
  }
  expect(
    result.leaks,
    `${result.input}/${result.mode} PASS must not leak`,
  ).toEqual([]);
  expect(
    result.explicitError,
    `${result.input}/${result.mode} needs explicit error`,
  ).toBeTruthy();
  expect(result.deskEdgeCount).toBe(0);
  const painted = result.leaks.filter(
    (l) =>
      l.field === "kei" ||
      l.field === "fairLine" ||
      l.field === "edge" ||
      l.field === "modelKei" ||
      l.field === "deskEdge",
  );
  expect(painted).toEqual([]);
}
