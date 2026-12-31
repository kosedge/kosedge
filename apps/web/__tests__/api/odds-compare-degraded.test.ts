import { beforeEach, describe, expect, it, vi } from "vitest";

const getOddsApiKeys = vi.fn();
const fetchOddsComparison = vi.fn();
const getCache = vi.fn();
const setCache = vi.fn();
const logError = vi.fn();

vi.mock("@/lib/odds-api-keys", () => ({
  getOddsApiKeys: () => getOddsApiKeys(),
}));

vi.mock("@/lib/odds-api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/odds-api")>();
  return {
    ...actual,
    fetchOddsComparison: (...args: unknown[]) => fetchOddsComparison(...args),
  };
});

vi.mock("@/lib/cache/redis", () => ({
  getCache: (...args: unknown[]) => getCache(...args),
  setCache: (...args: unknown[]) => setCache(...args),
}));

vi.mock("@/lib/logger", () => ({
  logError: (...args: unknown[]) => logError(...args),
}));

const { GET } = await import("@/app/api/odds/[sport]/compare/route");

function request() {
  return new Request("http://localhost/api/odds/nba/compare");
}

describe("GET /api/odds/[sport]/compare degraded", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getCache.mockResolvedValue(null);
    setCache.mockResolvedValue(undefined);
  });

  it("returns empty 200 when no Odds API keys are configured (no paid call)", async () => {
    getOddsApiKeys.mockReturnValue([]);
    const res = await GET(request(), {
      params: Promise.resolve({ sport: "nba" }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.rows).toEqual([]);
    expect(body.asOf).toBeNull();
    expect(fetchOddsComparison).not.toHaveBeenCalled();
  });

  it("returns 503 with a generic error when every key fails and Redis is down", async () => {
    getOddsApiKeys.mockReturnValue(["synthetic-key"]);
    getCache.mockResolvedValue(null);
    fetchOddsComparison.mockRejectedValue(new Error("ECONNREFUSED 10.0.0.1"));
    const res = await GET(request(), {
      params: Promise.resolve({ sport: "nba" }),
    });
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.error).toBe("Odds temporarily unavailable.");
    expect(JSON.stringify(body)).not.toMatch(/ECONNREFUSED|10\.0\.0\.1|stack/i);
    expect(res.headers.get("cache-control")).toMatch(/no-store/);
  });

  it("labels a prior snapshot stale instead of presenting it as live after a failed refresh", async () => {
    getOddsApiKeys.mockReturnValue(["synthetic-key"]);
    getCache.mockResolvedValue({
      ts: Date.now() - 8 * 60 * 60 * 1000,
      data: {
        rows: [
          {
            id: "g1",
            game: "Sample Away @ Sample Home",
            time: "7:00 PM ET",
            spread: {},
            moneyline: {},
            total: {},
          },
        ],
        books: [],
        asOf: "2026-12-30T00:00:00.000Z",
        bookAsOf: [],
      },
    });
    fetchOddsComparison.mockRejectedValue(new Error("upstream timed out"));
    const res = await GET(request(), {
      params: Promise.resolve({ sport: "nba" }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.stale).toBe(true);
    expect(body.rows).toHaveLength(1);
    expect(JSON.stringify(body)).not.toMatch(/upstream timed out/i);
  });
});
