import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const webRoot = process.cwd();

function readRel(rel: string): string {
  return readFileSync(path.join(webRoot, rel), "utf8");
}

const TODAY = "app/api/edge-board/[sport]/today/route.ts";
const NCAAM_TODAY = "app/api/edge-board/ncaam/today/route.ts";
const ASSEMBLE = "app/api/edge-board/[sport]/assemble/route.ts";
const PUBLIC = "lib/cfb-edge-board-public.ts";
const PRO = "lib/auth/pro.ts";
const SECRET_COMPARE = "lib/auth/secret-compare.ts";

const INTERNAL_WEB_APIS = [
  ASSEMBLE,
  TODAY,
  NCAAM_TODAY,
  "app/api/cfb/season-engine/status/route.ts",
  "app/api/cfb/season-engine/performance/route.ts",
  "app/api/cfb/season-engine/simulate/route.ts",
  "app/api/cfb/season-engine/project-game/route.ts",
  "app/api/nfl/season-engine/status/route.ts",
  "app/api/nfl/season-engine/true-pr/route.ts",
  "app/api/nfl/season-engine/game-boxes/route.ts",
  "app/api/nfl/season-engine/survivor/route.ts",
  "app/api/nfl/season-engine/survivor/plan/route.ts",
  "app/api/nfl/season-engine/survivor/suggest-paths/route.ts",
];

describe("Gate B route contracts", () => {
  it("keeps Coming Soon flags false", () => {
    const pub = readRel(PUBLIC);
    expect(pub).toContain("CFB_EDGE_BOARD_PUBLIC_ENABLED = false");
    expect(pub).toContain("NFL_EDGE_BOARD_PUBLIC_ENABLED = false");
  });

  it("keeps OPEN_ACCESS_PREVIEW fail-closed", () => {
    const pro = readRel(PRO);
    expect(pro).toContain("isOpenAccessPreviewEnabled");
    expect(pro).toContain('=== "true"');
    expect(pro).toContain("NEXT_PUBLIC_OPEN_ACCESS_PREVIEW is UI-only");
  });

  it("today routes fail-closed and do not use plain !== on the secret", () => {
    for (const rel of [TODAY, NCAAM_TODAY]) {
      const src = readRel(rel);
      expect(src, rel).toContain("verifyInternalApiSecret");
      expect(src, rel).not.toMatch(/provided !== expected/);
      expect(src, rel).toContain("PAGE_DATA_NO_STORE");
    }
    expect(readRel(TODAY)).toContain("isFootballPublicNumbersDisabled");
  });

  it("assemble is entitled + private and Coming Soon gated", () => {
    const src = readRel(ASSEMBLE);
    expect(src).toContain("gateEntitledOrInternalSecret");
    expect(src).toContain("pageDataPrivateJsonResponse");
    expect(src).toContain("isFootballPublicNumbersDisabled");
    expect(src).not.toContain("No INTERNAL_API_SECRET");
  });

  it("internal web API routes call the Gate B helper", () => {
    for (const rel of INTERNAL_WEB_APIS) {
      const src = readRel(rel);
      expect(
        src.includes("gateEntitledOrInternalSecret") ||
          src.includes("verifyInternalApiSecret"),
        rel,
      ).toBe(true);
    }
  });

  it("does not expose INTERNAL_API_SECRET via NEXT_PUBLIC_", () => {
    const env = readRel("lib/config/env.ts");
    expect(env).not.toContain("NEXT_PUBLIC_INTERNAL_API_SECRET");
    expect(readRel(SECRET_COMPARE)).toContain("timingSafeEqual");
  });

  it("KEI loaders are server-only (no client bundle of the pack)", () => {
    expect(readRel("lib/cfb-kei-artifacts.ts")).toContain(
      'import "server-only"',
    );
    expect(readRel("lib/kei-lines.ts")).toContain('import "server-only"');
    const client = readRel("components/pro/cfb/CfbProjectGameClient.tsx");
    expect(client).not.toContain("cfb-kei-artifacts");
    expect(client).not.toContain("findCfbKeiGame");
    expect(client).toContain("published_kei_spread_home");
  });

  it("project-game API attaches published KEI server-side", () => {
    const src = readRel("app/api/cfb/season-engine/project-game/route.ts");
    expect(src).toContain("findCfbKeiGame");
    expect(src).toContain("published_kei_spread_home");
    expect(src).toContain("gateEntitledOrInternalSecret");
  });
});
