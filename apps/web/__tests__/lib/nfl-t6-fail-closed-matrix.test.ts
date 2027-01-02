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

const CELLS: Array<{ input: T6Input; mode: T6Mode }> = T6_INPUTS.flatMap(
  (input) => T6_MODES.map((mode) => ({ input, mode })),
);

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

  it("covers every required input × failure mode (56 cells)", () => {
    expect(T6_INPUTS).toHaveLength(7);
    expect(T6_MODES).toHaveLength(8);
    expect(CELLS).toHaveLength(56);
    const matrix = t6RunMatrix();
    expect(matrix).toHaveLength(56);
    const keys = new Set(matrix.map((r) => `${r.input}/${r.mode}`));
    expect(keys.size).toBe(56);
  });

  it.each(CELLS)(
    "$input × $mode — evaluate fail-closed (no stale/default fallback)",
    ({ input, mode }) => {
      const result = t6RunCell(input, mode);
      expect(result.input).toBe(input);
      expect(result.mode).toBe(mode);
      expect(["PASS", "FAIL", "NOT-COVERED"]).toContain(result.status);
      expect(result.notes.length).toBeGreaterThan(0);

      if (result.status === "PASS") {
        assertFailClosed(result);
      }
      if (result.status === "FAIL") {
        expect(
          result.leaks.length > 0 || !result.explicitError,
          `${input}/${mode} marked FAIL but produced neither a leak nor a missing error`,
        ).toBe(true);
        // A FAIL cell must not be silent: report the leaked field names.
        if (result.leaks.length) {
          const fields = new Set(result.leaks.map((l) => l.field));
          expect(
            [
              "kei",
              "fairLine",
              "edge",
              "modelKei",
              "deskEdge",
              "fallback",
            ].some((f) =>
              fields.has(f as (typeof result.leaks)[number]["field"]),
            ),
          ).toBe(true);
        }
      }
    },
  );

  it("matrix summary is fully evaluated and lists FAIL rows as findings", () => {
    const matrix = t6RunMatrix();
    const counts = t6MatrixCounts(matrix);
    expect(counts).toEqual({
      pass: 0,
      fail: 56,
      notCovered: 0,
      total: 56,
    });

    const fails = matrix.filter((r) => r.status === "FAIL");
    expect(fails).toHaveLength(56);
    for (const row of fails) {
      expect(
        row.leaks.length > 0 || !row.explicitError,
        `${row.input}/${row.mode} FAIL without leak or missing explicit error`,
      ).toBe(true);
    }

    const doc = readRepo("docs/model/T6_FAIL_CLOSED_MATRIX_20261231.md");
    expect(doc).toContain("**PASS**");
    expect(doc).toMatch(/\|\s*\*\*0\*\*\s*\|/);
    expect(doc).toMatch(/\|\s*\*\*56\*\*\s*\|/);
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
