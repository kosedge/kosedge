import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isPublicProPath } from "@/lib/pro-public-paths";
import {
  FEATURE_GATE_AUTH,
  featureHref,
  pageFileToRoutePattern,
  routeMatchesPageFile,
  SUBSCRIPTION_FEATURES,
  type SubscriptionFeature,
} from "@/lib/config/subscription-value";
import { MONTHLY_PLAN, WEEKLY_PLAN, YEARLY_PLAN } from "@/lib/config/pricing";

const webRoot = process.cwd();

function readRel(rel: string): string {
  return readFileSync(path.join(webRoot, rel), "utf8");
}

function isRouteGroup(name: string): boolean {
  return name.startsWith("(") && name.endsWith(")");
}

function isDynamicSeg(name: string): boolean {
  return name.startsWith("[") && name.endsWith("]");
}

function resolveHrefToPageFile(href: string): string | null {
  const segs = href.split("/").filter(Boolean);

  function search(currentRel: string, remaining: string[]): string | null {
    const abs = path.join(webRoot, currentRel);
    if (!existsSync(abs)) return null;
    if (remaining.length === 0) {
      const page = path.join(currentRel, "page.tsx");
      return existsSync(path.join(webRoot, page)) ? page : null;
    }
    const [head, ...rest] = remaining;
    for (const ent of readdirSync(abs, { withFileTypes: true })) {
      if (!ent.isDirectory()) continue;
      if (isRouteGroup(ent.name)) {
        const hit = search(path.join(currentRel, ent.name), remaining);
        if (hit) return hit;
      }
      if (ent.name === head || isDynamicSeg(ent.name)) {
        const hit = search(path.join(currentRel, ent.name), rest);
        if (hit) return hit;
      }
    }
    return null;
  }

  return search("app", segs);
}

describe("subscription comparison rows: route exists and gate matches lib/auth", () => {
  const layout = readRel("app/(pro)/pro/layout.tsx");
  const proAuth = readRel("lib/auth/pro.ts");
  const publicPaths = readRel("lib/pro-public-paths.ts");

  it("keeps displayed prices unchanged (owned by pricing.ts / PR #721)", () => {
    expect(WEEKLY_PLAN.price).toBe("$5.99");
    expect(MONTHLY_PLAN.price).toBe("$12.99");
    expect(YEARLY_PLAN.price).toBe("$116.91");
  });

  it("pins Pro layout and entitled Insights to lib/auth", () => {
    expect(layout).toContain("getProAccessState");
    expect(layout).toContain("isPublicProPath");
    expect(proAuth).toContain("export async function getProAccessState");
    expect(proAuth).toContain("export async function isEntitledProUser");
    expect(publicPaths).toContain("/pro/model-transparency");
  });

  it("maps every comparison row to an existing page whose gate matches lib/auth", () => {
    expect(SUBSCRIPTION_FEATURES.length).toBeGreaterThanOrEqual(12);

    for (const row of SUBSCRIPTION_FEATURES) {
      expect(existsSync(path.join(webRoot, row.pageFile)), row.pageFile).toBe(
        true,
      );
      expect(
        routeMatchesPageFile(row.route, row.pageFile),
        `${row.id} route ${row.route} vs ${pageFileToRoutePattern(row.pageFile)}`,
      ).toBe(true);

      const href = featureHref(row);
      expect(href, row.id).not.toMatch(/\[/);
      const hrefPage = resolveHrefToPageFile(href);
      expect(hrefPage, `${row.id} href ${href}`).toBeTruthy();

      assertGate(row);
      assertComingSoonHonesty(row);
    }
  });

  it("does not sell any CFB model row as Included", () => {
    const cfbModelRows = SUBSCRIPTION_FEATURES.filter(isCfbModelRow);
    expect(cfbModelRows.map((row) => row.id).sort()).toEqual(
      [
        "cfb-pro-slate",
        "cfb-projections",
        "cfb-project-game",
        "cfb-public-edge-board",
      ].sort(),
    );
    for (const row of cfbModelRows) {
      expect(row.pro, row.id).not.toBe("included");
      expect(row.free, row.id).not.toBe("included");
      expect(row.availability, row.id).toBe("coming_soon");
    }

    const kei = SUBSCRIPTION_FEATURES.find((row) => row.id === "kei-lines");
    expect(kei?.href).toBe("/pro/kei-lines");
    expect(kei?.pro).toBe("coming_soon");
    expect(kei?.availability).toBe("live");
    expect(kei?.description).toContain("Football KEI coming soon");
  });
});

function isCfbModelRow(row: SubscriptionFeature): boolean {
  return row.id.startsWith("cfb-");
}

function underProTree(pageFile: string): boolean {
  return pageFile.startsWith("app/(pro)/");
}

function assertGate(row: SubscriptionFeature) {
  const contract = FEATURE_GATE_AUTH[row.gate];
  const pageSrc = readRel(row.pageFile);
  const hrefPath = featureHref(row).split("?")[0];

  expect(underProTree(row.pageFile), row.id).toBe(contract.usesProLayout);
  expect(isPublicProPath(hrefPath) || isPublicProPath(row.route), row.id).toBe(
    contract.publicProPath,
  );

  if (row.gate === "pro-layout") {
    expect(readRel("app/(pro)/pro/layout.tsx")).toContain(
      FEATURE_GATE_AUTH["pro-layout"].layoutMustImport,
    );
    expect(isPublicProPath(hrefPath), row.id).toBe(false);
  }

  if (row.gate === "insights-entitled") {
    expect(pageSrc, row.id).toContain(
      FEATURE_GATE_AUTH["insights-entitled"].pageMustImport,
    );
    expect(underProTree(row.pageFile), row.id).toBe(false);
  }

  if (row.gate === "public") {
    expect(pageSrc, row.id).not.toContain("getProAccessState");
  }
}

function assertComingSoonHonesty(row: SubscriptionFeature) {
  if (row.availability === "coming_soon") {
    expect(["not_included", "coming_soon", "teaser"]).toContain(row.free);
    expect(row.pro).not.toBe("included");
    expect(row.free).not.toBe("included");
  }

  if (row.comingSoonFlag) {
    const flagFile = row.comingSoonFlagFile ?? "lib/cfb-edge-board-public.ts";
    const src = readRel(flagFile);
    expect(src).toContain(`${row.comingSoonFlag} = false`);
    expect(row.availability).toBe("coming_soon");
  }
}
