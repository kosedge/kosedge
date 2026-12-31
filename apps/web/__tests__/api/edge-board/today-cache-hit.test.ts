/**
 * T6 today cache-hit golden: re-gate through today/route.ts's actual cache
 * path (mocked redis layer), not a second assemble pass.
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
import { getCache } from "@/lib/cache/redis";
import { fairLinesToEdgeBoardRows } from "@/lib/nfl-edge-board-from-fair-lines";
import {
  T6_MODEL_VERSION,
  T6_NOW_MS,
  t6Canon,
  t6ProductionFairLineRow,
} from "../../lib/nfl-t6-fail-closed-fixtures";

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
    const row = t6ProductionFairLineRow();
    const converted = fairLinesToEdgeBoardRows([row], {
      oddsAsOf:
        typeof row.oddsCapturedAt === "string" ? row.oddsCapturedAt : null,
    });
    expect(converted).toHaveLength(2);
    vi.mocked(getCache).mockResolvedValue({
      rows: converted,
      ts: T6_NOW_MS,
    });

    const res = await GET(
      new Request("http://localhost/api/edge-board/nfl/today"),
      { params: Promise.resolve({ sport: "nfl" }) },
    );
    const data = (await res.json()) as { rows: unknown[] };

    expect(res.status).toBe(200);
    expect(assembleEdgeBoardRows).not.toHaveBeenCalled();
    expect(getCache).toHaveBeenCalled();
    expect(data.rows).toHaveLength(2);
    expect(t6Canon(data.rows)).toBe(t6Canon(converted));
    expect((data.rows[0] as { modelVersion?: string }).modelVersion).toBe(
      T6_MODEL_VERSION,
    );
  });
});
