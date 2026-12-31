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
  T6_NOW_MS,
  t6ProductionFairLineRow,
} from "./nfl-t6-fail-closed-fixtures";

describe("getEdgeBoardRows NFL tonight (N-C)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Fixture kickoff is 2026-12-31T21:00Z; freeze before that so wall-clock
    // after kickoff does not scrub KEI as as_of_after_kickoff.
    vi.useFakeTimers({ now: T6_NOW_MS, toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("scrubs fail-closed internals on tonight rows", async () => {
    const row = t6ProductionFairLineRow();
    const converted = fairLinesToEdgeBoardRows([row], {
      oddsAsOf:
        typeof row.oddsCapturedAt === "string" ? row.oddsCapturedAt : null,
    });
    vi.mocked(loadAssembledEdgeBoardRows).mockResolvedValue(converted);

    const out = await getEdgeBoardRows("nfl");
    expect(out).toHaveLength(2);
    expect(out[0]?.kei).toBe(converted[0]?.kei);
    for (const boardRow of out) {
      const rec = boardRow as Record<string, unknown>;
      for (const key of NFL_FAIL_CLOSED_CUSTOMER_INTERNAL_KEYS) {
        expect(rec).not.toHaveProperty(key);
      }
    }
  });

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
