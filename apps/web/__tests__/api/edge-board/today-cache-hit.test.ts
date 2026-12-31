/**
 * T6 today cache-hit golden: re-gate through today/route.ts's actual cache
 * path (mocked redis / in-memory layer), not a second assemble pass.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/internal-secret", () => ({
  verifyInternalApiSecret: vi.fn(() => ({ ok: true })),
  internalSecretErrorResponse: vi.fn(),
}));

vi.mock("@/lib/cfb-edge-board-public", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/cfb-edge-board-public")>();
  return {
    ...actual,
    isFootballPublicNumbersDisabled: vi.fn(() => false),
  };
});

vi.mock("@/lib/cache/redis", () => ({
  getCache: vi.fn(),
  setCache: vi.fn(),
  getCached: vi.fn(),
  getRedisClient: vi.fn(() => null),
  invalidateCache: vi.fn(),
}));

vi.mock("@/lib/odds-api-keys", () => ({
  getOddsApiKeys: vi.fn(() => []),
}));

vi.mock("@/lib/build-edge-board-rows", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/build-edge-board-rows")>();
  return {
    ...actual,
    assembleEdgeBoardRows: vi.fn(async () => {
      throw new Error("assembleEdgeBoardRows must not run on today cache hit");
    }),
  };
});

import {
  GET,
  resetTodaySportCacheForTests,
} from "@/app/api/edge-board/[sport]/today/route";
import { assembleEdgeBoardRows } from "@/lib/build-edge-board-rows";
import { getCache, setCache } from "@/lib/cache/redis";
import {
  NFL_FAIL_CLOSED_CUSTOMER_INTERNAL_KEYS,
  scrubEdgeBoardAssembleCustomerRows,
} from "@/lib/edge-board-assemble-quarantine";
import { applyNflFailClosedToAssembledBoard } from "@/lib/nfl-assemble-fail-closed";
import { fairLinesToEdgeBoardRows } from "@/lib/nfl-edge-board-from-fair-lines";
import type { EdgeBoardRow } from "@kosedge/contracts";
import {
  T6_NOW_MS,
  t6Canon,
  t6ProductionFairLineRow,
} from "../../lib/nfl-t6-fail-closed-fixtures";

function convertedRows(): EdgeBoardRow[] {
  const row = t6ProductionFairLineRow();
  return fairLinesToEdgeBoardRows([row], {
    oddsAsOf:
      typeof row.oddsCapturedAt === "string" ? row.oddsCapturedAt : null,
  });
}

function gatedRows(rows: EdgeBoardRow[]): EdgeBoardRow[] {
  return applyNflFailClosedToAssembledBoard(rows, { nowMs: T6_NOW_MS });
}

function customerResponseRows(rows: EdgeBoardRow[]): Record<string, unknown>[] {
  return JSON.parse(
    JSON.stringify(scrubEdgeBoardAssembleCustomerRows(gatedRows(rows), "nfl")),
  ) as Record<string, unknown>[];
}

function expectNoFailClosedInternals(row: Record<string, unknown>): void {
  for (const key of NFL_FAIL_CLOSED_CUSTOMER_INTERNAL_KEYS) {
    expect(row).not.toHaveProperty(key);
  }
}

function expectHasFailClosedInternals(row: Record<string, unknown>): void {
  expect(row.modelVersion).toBeDefined();
  expect(row.projectionCreatedAt).toBeDefined();
  expect(row.oddsCapturedAt).toBeDefined();
}

async function getToday() {
  return GET(new Request("http://localhost/api/edge-board/nfl/today"), {
    params: Promise.resolve({ sport: "nfl" }),
  });
}

describe("GET /api/edge-board/nfl/today cache hit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetTodaySportCacheForTests();
    vi.spyOn(Date, "now").mockReturnValue(T6_NOW_MS);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("re-gates converter-shaped rows through today/route.ts redis cache hit", async () => {
    const converted = convertedRows();
    expect(converted).toHaveLength(2);
    vi.mocked(getCache).mockResolvedValue({
      rows: converted,
      ts: T6_NOW_MS,
    });

    const res = await getToday();
    const data = (await res.json()) as { rows: Record<string, unknown>[] };

    expect(res.status).toBe(200);
    expect(assembleEdgeBoardRows).not.toHaveBeenCalled();
    expect(getCache).toHaveBeenCalled();
    expect(data.rows).toHaveLength(2);
    expect(data.rows).toEqual(customerResponseRows(converted));
    expect((data.rows[0] as { modelVersion?: string }).modelVersion).toBe(
      undefined,
    );
    for (const row of data.rows) expectNoFailClosedInternals(row);
  });

  it("in-memory cache hit scrubs internals (N-C)", async () => {
    const converted = convertedRows();
    vi.mocked(getCache).mockResolvedValue({
      rows: converted,
      ts: T6_NOW_MS,
    });
    await getToday();
    vi.mocked(getCache).mockClear();
    vi.mocked(assembleEdgeBoardRows).mockClear();

    const res = await getToday();
    const data = (await res.json()) as { rows: Record<string, unknown>[] };
    expect(res.status).toBe(200);
    expect(assembleEdgeBoardRows).not.toHaveBeenCalled();
    expect(getCache).not.toHaveBeenCalled();
    expect(data.rows).toEqual(customerResponseRows(converted));
    for (const row of data.rows) expectNoFailClosedInternals(row);
  });

  it("fresh assemble caches gated-unscrubbed rows and scrubs the response (N-C)", async () => {
    const converted = convertedRows();
    vi.mocked(getCache).mockResolvedValue(null);
    vi.mocked(assembleEdgeBoardRows).mockResolvedValue(converted);

    const res = await getToday();
    const data = (await res.json()) as { rows: Record<string, unknown>[] };
    expect(res.status).toBe(200);
    expect(assembleEdgeBoardRows).toHaveBeenCalled();
    expect(setCache).toHaveBeenCalled();
    const stored = vi.mocked(setCache).mock.calls[0]?.[1] as {
      rows: Record<string, unknown>[];
    };
    expect(stored.rows).toHaveLength(2);
    for (const row of stored.rows) expectHasFailClosedInternals(row);
    expect(t6Canon(stored.rows)).toBe(t6Canon(gatedRows(converted)));
    for (const row of data.rows) expectNoFailClosedInternals(row);
    expect(data.rows).toEqual(customerResponseRows(converted));
  });

  it("fresh fill then in-memory hit still paints and scrubs internals", async () => {
    const converted = convertedRows();
    vi.mocked(getCache).mockResolvedValue(null);
    vi.mocked(assembleEdgeBoardRows).mockResolvedValue(converted);

    const first = await getToday();
    expect(first.status).toBe(200);
    vi.mocked(getCache).mockClear();
    vi.mocked(assembleEdgeBoardRows).mockClear();
    vi.mocked(assembleEdgeBoardRows).mockImplementation(async () => {
      throw new Error("assembleEdgeBoardRows must not run on today cache hit");
    });

    const res = await getToday();
    const data = (await res.json()) as { rows: Record<string, unknown>[] };
    expect(res.status).toBe(200);
    expect(assembleEdgeBoardRows).not.toHaveBeenCalled();
    expect(getCache).not.toHaveBeenCalled();
    expect(data.rows).toEqual(customerResponseRows(converted));
    for (const row of data.rows) expectNoFailClosedInternals(row);
  });

  it("fresh fill then redis hit still paints and scrubs internals", async () => {
    const converted = convertedRows();
    vi.mocked(getCache).mockResolvedValue(null);
    vi.mocked(assembleEdgeBoardRows).mockResolvedValue(converted);

    const first = await getToday();
    expect(first.status).toBe(200);
    const stored = vi.mocked(setCache).mock.calls[0]?.[1] as {
      rows: Record<string, unknown>[];
      ts: number;
    };
    expect(stored?.rows).toBeDefined();
    for (const row of stored.rows) expectHasFailClosedInternals(row);

    resetTodaySportCacheForTests();
    vi.mocked(getCache).mockResolvedValue(stored);
    vi.mocked(assembleEdgeBoardRows).mockClear();
    vi.mocked(assembleEdgeBoardRows).mockImplementation(async () => {
      throw new Error("assembleEdgeBoardRows must not run on today cache hit");
    });

    const res = await getToday();
    const data = (await res.json()) as { rows: Record<string, unknown>[] };
    expect(res.status).toBe(200);
    expect(assembleEdgeBoardRows).not.toHaveBeenCalled();
    expect(getCache).toHaveBeenCalled();
    expect(data.rows).toEqual(customerResponseRows(converted));
    for (const row of data.rows) expectNoFailClosedInternals(row);
  });

  it("cache-hit with a bad cached row fails closed per market (Path 3)", async () => {
    const converted = convertedRows();
    const poisoned = converted.map((boardRow) =>
      boardRow.market === "Spread"
        ? { ...boardRow, keiSpreadHome: Number.NaN, kei: "not-a-line" }
        : boardRow,
    );
    vi.mocked(getCache).mockResolvedValue({
      rows: poisoned,
      ts: T6_NOW_MS,
    });

    const res = await getToday();
    const data = (await res.json()) as { rows: Record<string, unknown>[] };
    expect(res.status).toBe(200);
    expect(assembleEdgeBoardRows).not.toHaveBeenCalled();
    const spread = data.rows.find((r) => r.market === "Spread");
    const total = data.rows.find((r) => r.market === "Total");
    expect(spread?.kei).toBeUndefined();
    expect(
      (spread?.decision as { reason?: string } | undefined)?.reason,
    ).toBeTruthy();
    expect(total?.kei).toBe(converted.find((r) => r.market === "Total")?.kei);
    for (const row of data.rows) expectNoFailClosedInternals(row);
  });

  it("in-memory cache hit with a bad cached row fails closed per market", async () => {
    const converted = convertedRows();
    const poisoned = converted.map((boardRow) =>
      boardRow.market === "Spread"
        ? { ...boardRow, keiSpreadHome: Number.NaN, kei: "not-a-line" }
        : boardRow,
    );
    vi.mocked(getCache).mockResolvedValue({
      rows: poisoned,
      ts: T6_NOW_MS,
    });
    await getToday();
    vi.mocked(getCache).mockClear();
    vi.mocked(assembleEdgeBoardRows).mockClear();

    const res = await getToday();
    const data = (await res.json()) as { rows: Record<string, unknown>[] };
    expect(res.status).toBe(200);
    expect(assembleEdgeBoardRows).not.toHaveBeenCalled();
    expect(getCache).not.toHaveBeenCalled();
    const spread = data.rows.find((r) => r.market === "Spread");
    const total = data.rows.find((r) => r.market === "Total");
    expect(spread?.kei).toBeUndefined();
    expect(
      (spread?.decision as { reason?: string } | undefined)?.reason,
    ).toBeTruthy();
    expect(total?.kei).toBe(converted.find((r) => r.market === "Total")?.kei);
    for (const row of data.rows) expectNoFailClosedInternals(row);
  });
});
