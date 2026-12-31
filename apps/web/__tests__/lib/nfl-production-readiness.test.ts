import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchNflProductionReadiness } from "@/lib/nfl-production-readiness";

const SYNTHETIC = "test-synthetic-secret-not-real"; // pragma: allowlist secret

describe("fetchNflProductionReadiness C10 header", () => {
  const prevSecret = process.env.INTERNAL_API_SECRET;

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    if (prevSecret === undefined) delete process.env.INTERNAL_API_SECRET;
    else process.env.INTERNAL_API_SECRET = prevSecret;
  });

  it("fail-closes without fetching when INTERNAL_API_SECRET is unset", async () => {
    delete process.env.INTERNAL_API_SECRET;
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const result = await fetchNflProductionReadiness();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(result.status).toBe("unknown");
    expect(result.error).toContain("not configured");
  });

  it("fail-closes when INTERNAL_API_SECRET is whitespace (no empty header)", async () => {
    process.env.INTERNAL_API_SECRET = "   ";
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const result = await fetchNflProductionReadiness();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(result.status).toBe("unknown");
    expect(result.error).toContain("not configured");
  });

  it("sends x-kosedge-secret and never an empty header", async () => {
    process.env.INTERNAL_API_SECRET = SYNTHETIC;
    const fetchSpy = vi.fn(async (_url: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      expect(headers.get("x-kosedge-secret")).toBe(SYNTHETIC);
      expect(headers.get("x-kosedge-secret")).not.toBe("");
      return new Response(
        JSON.stringify({
          status: "go",
          reasons: [],
          metrics: { sample_size: 12 },
          gating_checks: { clv_ok: true },
        }),
        { status: 200 },
      );
    });
    vi.stubGlobal("fetch", fetchSpy);
    const result = await fetchNflProductionReadiness();
    expect(fetchSpy).toHaveBeenCalled();
    expect(result.status).toBe("go");
    expect(result.sampleSize).toBe(12);
    expect(result.clvOk).toBe(true);
  });
});
