import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/cfb-edge-board-public", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/cfb-edge-board-public")>();
  return {
    ...actual,
    isFootballPublicNumbersDisabled: vi.fn(() => false),
  };
});

vi.mock("@/lib/build-edge-board-rows", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/build-edge-board-rows")>();
  return {
    ...actual,
    loadAssembledEdgeBoardRows: vi.fn(),
  };
});

import { readFileSync } from "node:fs";
import path from "node:path";
import { loadAssembledEdgeBoardRows } from "@/lib/build-edge-board-rows";
import { NFL_FAIL_CLOSED_CUSTOMER_INTERNAL_KEYS } from "@/lib/edge-board-assemble-quarantine";
import { getEdgeBoardRows } from "@/lib/edge-board-tonight";
import { fairLinesToEdgeBoardRows } from "@/lib/nfl-edge-board-from-fair-lines";
import {
  T6_KICKOFF_ISO,
  T6_NOW_MS,
  t6ProductionFairLineRow,
} from "./nfl-t6-fail-closed-fixtures";

/** Fixture kickoff 2026-12-31T21:00Z. Wall-clock after that is kickoff_in_play. */
const T6_KICKOFF_MS = Date.parse(T6_KICKOFF_ISO);
const AFTER_KICKOFF_MS = T6_KICKOFF_MS + 1;
/** UTC calendar rolls to 2027-01-01; still 19:00 ET on 2026-12-31. */
const UTC_NEW_YEAR_MS = Date.parse("2027-01-01T00:00:00.000Z");
/** America/New_York midnight 2026-12-31 → 2027-01-01 (EST, UTC−5). */
const ET_NEW_YEAR_MS = Date.parse("2027-01-01T05:00:00.000Z");

type TonightBoardRow = Record<string, unknown> & {
  kei?: unknown;
  modelKei?: unknown;
  fairLine?: unknown;
  publishTag?: unknown;
  actionLabel?: unknown;
  decision?: { reason?: string };
};

function freezeNow(nowMs: number) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(nowMs);
}

async function loadTonightRows() {
  const row = t6ProductionFairLineRow();
  const converted = fairLinesToEdgeBoardRows([row], {
    oddsAsOf:
      typeof row.oddsCapturedAt === "string" ? row.oddsCapturedAt : null,
  });
  vi.mocked(loadAssembledEdgeBoardRows).mockResolvedValue(converted);
  const out = (await getEdgeBoardRows("nfl")) as TonightBoardRow[];
  return { converted: converted as TonightBoardRow[], out };
}

function expectConverterKei(converted: TonightBoardRow[]) {
  expect(converted).toHaveLength(2);
  expect(converted[0]?.kei).toBe("-6.5");
  expect(converted[1]?.kei).toBeDefined();
}

function expectInternalsScrubbed(out: TonightBoardRow[]) {
  expect(out).toHaveLength(2);
  for (const boardRow of out) {
    const rec = boardRow as Record<string, unknown>;
    for (const key of NFL_FAIL_CLOSED_CUSTOMER_INTERNAL_KEYS) {
      expect(rec).not.toHaveProperty(key);
    }
  }
}

describe("getEdgeBoardRows NFL tonight (N-C)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("scrubs fail-closed internals on tonight rows (pregame, T6 frozen now)", async () => {
    freezeNow(T6_NOW_MS);
    const { converted, out } = await loadTonightRows();
    expectConverterKei(converted);
    expectInternalsScrubbed(out);
    expect(out[0]?.kei).toBe(converted[0]?.kei);
    expect(out[1]?.kei).toBe(converted[1]?.kei);
  });

  it.each([
    { label: "1ms after fixture kickoff", nowMs: AFTER_KICKOFF_MS },
    { label: "UTC New Year (2027-01-01T00:00Z)", nowMs: UTC_NEW_YEAR_MS },
    { label: "ET New Year (midnight America/New_York)", nowMs: ET_NEW_YEAR_MS },
  ])(
    "strips KEI after kickoff ($label) without dropping rows or leaking internals",
    async ({ nowMs }) => {
      freezeNow(nowMs);
      const { converted, out } = await loadTonightRows();
      expectConverterKei(converted);
      expectInternalsScrubbed(out);
      for (const boardRow of out) {
        expect(boardRow.kei).toBeUndefined();
        expect(boardRow.modelKei).toBeUndefined();
        expect(boardRow.fairLine).toBeUndefined();
        expect(boardRow.publishTag).toBeUndefined();
        expect(boardRow.actionLabel).toBeUndefined();
        expect(boardRow.decision?.reason).toBe("kickoff_in_play");
      }
    },
  );

  it("does not cache tonight rows (no setCache of scrubbed or gated payload)", () => {
    const src = readFileSync(
      path.join(__dirname, "../../lib/edge-board-tonight.ts"),
      "utf8",
    );
    expect(src).not.toMatch(/\bsetCache\b/);
    expect(src).not.toMatch(/\bgetCache\b/);
    expect(src).toContain("cache gated-unscrubbed");
  });
});
