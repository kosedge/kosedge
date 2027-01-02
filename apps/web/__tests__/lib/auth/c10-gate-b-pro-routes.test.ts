import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PAGE_DATA_NO_STORE } from "@/lib/page-data-cache";

vi.mock("@/lib/auth/pro", () => ({
  getProAccessState: vi.fn(),
}));

vi.mock("@/lib/nfl-fair-lines", () => ({
  fetchNflFairLines: vi.fn(),
}));
vi.mock("@/lib/nfl-edges", () => ({
  fetchNflEdgesDesk: vi.fn(),
}));

import { getProAccessState } from "@/lib/auth/pro";
import { GET as getNflFair } from "@/app/api/nfl/fair-lines/route";
import { GET as getEdgesDesk } from "@/app/api/nfl/edges-desk/route";
import {
  GET as getLineCurve,
  POST as postLineCurve,
} from "@/app/api/line-curve/route";
import { POST as postLineCurveOptimize } from "@/app/api/line-curve/optimize/route";

const SYNTHETIC = "test-synthetic-secret-not-real"; // pragma: allowlist secret
const NO_STORE = PAGE_DATA_NO_STORE;
const webRoot = process.cwd();

function readRel(rel: string): string {
  return readFileSync(path.join(webRoot, rel), "utf8");
}

function req(url: string, init?: RequestInit): Request {
  return new Request(url, init);
}

function reqWithSecret(url: string, init?: RequestInit): Request {
  const headers = new Headers(init?.headers);
  headers.set("x-kosedge-secret", SYNTHETIC);
  return new Request(url, { ...init, headers });
}

const PRO_ONLY_ROUTES: Array<{
  name: string;
  file: string;
  call: (withSecret: boolean) => Promise<Response>;
}> = [
  {
    name: "GET /api/nfl/fair-lines",
    file: "app/api/nfl/fair-lines/route.ts",
    call: (withSecret) =>
      getNflFair(
        (withSecret ? reqWithSecret : req)(
          "http://localhost/api/nfl/fair-lines",
        ),
      ),
  },
  {
    name: "GET /api/nfl/edges-desk",
    file: "app/api/nfl/edges-desk/route.ts",
    call: (withSecret) =>
      getEdgesDesk(
        (withSecret ? reqWithSecret : req)(
          "http://localhost/api/nfl/edges-desk",
        ),
      ),
  },
  {
    name: "GET /api/line-curve",
    file: "app/api/line-curve/route.ts",
    call: (withSecret) =>
      getLineCurve(
        (withSecret ? reqWithSecret : req)("http://localhost/api/line-curve"),
      ),
  },
  {
    name: "POST /api/line-curve",
    file: "app/api/line-curve/route.ts",
    call: (withSecret) =>
      postLineCurve(
        (withSecret ? reqWithSecret : req)("http://localhost/api/line-curve", {
          method: "POST",
          body: "{}",
        }),
      ),
  },
  {
    name: "POST /api/line-curve/optimize",
    file: "app/api/line-curve/optimize/route.ts",
    call: (withSecret) =>
      postLineCurveOptimize(
        (withSecret ? reqWithSecret : req)(
          "http://localhost/api/line-curve/optimize",
          { method: "POST", body: "{}" },
        ),
      ),
  },
];

describe("C10 closure — Pro-gated routes pin current gating", () => {
  const prevSecret = process.env.INTERNAL_API_SECRET;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.INTERNAL_API_SECRET = SYNTHETIC;
  });

  afterEach(() => {
    if (prevSecret === undefined) delete process.env.INTERNAL_API_SECRET;
    else process.env.INTERNAL_API_SECRET = prevSecret;
  });

  it("auth path is Pro session only (not C10 secret, not entitled-or-secret)", () => {
    for (const route of PRO_ONLY_ROUTES) {
      const src = readRel(route.file);
      expect(src, route.name).toContain("getProAccessState");
      expect(src, route.name).not.toContain("gateEntitledOrInternalSecret");
      expect(src, route.name).not.toContain("verifyInternalApiSecret");
      expect(src, route.name).not.toContain("gateInternalSecret");
    }
  });

  it("unauthenticated without secret → 401 private,no-store", async () => {
    vi.mocked(getProAccessState).mockResolvedValue("unauthenticated");
    for (const route of PRO_ONLY_ROUTES) {
      const res = await route.call(false);
      expect(res.status, route.name).toBe(401);
      expect(res.headers.get("Cache-Control"), route.name).toBe(NO_STORE);
      const body = (await res.json()) as { error?: string };
      expect(body.error, route.name).toBe("Unauthorized");
    }
  });

  it("unauthenticated with a valid synthetic x-kosedge-secret still 401 (no secret bypass)", async () => {
    vi.mocked(getProAccessState).mockResolvedValue("unauthenticated");
    for (const route of PRO_ONLY_ROUTES) {
      const res = await route.call(true);
      expect(res.status, route.name).toBe(401);
      const body = (await res.json()) as { error?: string };
      expect(body.error, route.name).toBe("Unauthorized");
    }
  });

  it("authorized Pro proceeds past the session gate (Coming Soon may still 503)", async () => {
    vi.mocked(getProAccessState).mockResolvedValue("authorized");
    for (const route of PRO_ONLY_ROUTES) {
      const res = await route.call(false);
      expect(res.status, route.name).not.toBe(401);
      expect([200, 503], route.name).toContain(res.status);
    }
  });
});
