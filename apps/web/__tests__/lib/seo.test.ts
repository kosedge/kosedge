import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import {
  ROBOTS_ALLOW,
  ROBOTS_DISALLOW,
  SITE_ORIGIN,
  STATIC_PUBLIC_PATHS,
  buildPublicSitemap,
  isDisallowedForIndex,
  organizationJsonLd,
  publicPageMetadata,
} from "@/lib/seo";
import { PUBLIC_PRO_PATH_PREFIXES } from "@/lib/pro-public-paths";
import {
  CFB_EDGE_BOARD_PUBLIC_ENABLED,
  NFL_EDGE_BOARD_PUBLIC_ENABLED,
} from "@/lib/cfb-edge-board-public";

const webRoot = path.join(__dirname, "../..");

function readRel(rel: string): string {
  return readFileSync(path.join(webRoot, rel), "utf8");
}

describe("public web SEO surface", () => {
  it("keeps football public numbers off", () => {
    expect(NFL_EDGE_BOARD_PUBLIC_ENABLED).toBe(false);
    expect(CFB_EDGE_BOARD_PUBLIC_ENABLED).toBe(false);
  });

  it("robots.txt allows public pages and blocks Pro, API, auth, and dev", () => {
    const doc = robots();
    expect(doc.sitemap).toBe(`${SITE_ORIGIN}/sitemap.xml`);
    expect(doc.host).toBe(SITE_ORIGIN);
    const rules = Array.isArray(doc.rules) ? doc.rules[0] : doc.rules;
    expect(rules?.allow).toEqual([...ROBOTS_ALLOW]);
    expect(rules?.disallow).toEqual([...ROBOTS_DISALLOW]);
    expect(ROBOTS_DISALLOW).toEqual([
      "/pro/",
      "/api/",
      "/auth/",
      "/account/",
      "/dev/",
      "/wall-chart/",
    ]);
    expect(ROBOTS_ALLOW).toEqual([
      "/",
      "/pro/nfl/launch-notes",
      "/pro/model-transparency",
    ]);
  });

  it("classifies index vs noindex paths", () => {
    expect(isDisallowedForIndex("/")).toBe(false);
    expect(isDisallowedForIndex("/edge-board/cfb")).toBe(false);
    expect(isDisallowedForIndex("/pricing")).toBe(false);
    expect(isDisallowedForIndex("/privacy")).toBe(false);
    expect(isDisallowedForIndex("/pro")).toBe(true);
    expect(isDisallowedForIndex("/pro/cfb/overview")).toBe(true);
    expect(isDisallowedForIndex("/pro/nfl/launch-notes")).toBe(false);
    expect(isDisallowedForIndex("/pro/model-transparency")).toBe(false);
    expect(isDisallowedForIndex("/wall-chart/nfl-2026")).toBe(true);
    expect(isDisallowedForIndex("/api/edge-board/cfb/assemble")).toBe(true);
    expect(isDisallowedForIndex("/auth/signin")).toBe(true);
    expect(isDisallowedForIndex("/account")).toBe(true);
    expect(isDisallowedForIndex("/account/billing")).toBe(true);
    expect(isDisallowedForIndex("/faq")).toBe(false);
    expect(isDisallowedForIndex("/dev/edge-board-mobile-qa")).toBe(true);
  });

  it("sitemap lists public pages and never gated /pro or /api", () => {
    const entries = buildPublicSitemap();
    const paths = entries.map((e) => e.path);

    for (const pathName of STATIC_PUBLIC_PATHS) {
      expect(paths).toContain(pathName);
    }
    expect(paths).toContain("/edge-board/cfb");
    expect(paths).toContain("/edge-board/ncaam");
    expect(paths).toContain("/odds/cfb");
    expect(paths).toContain("/record/cfb");
    expect(paths).not.toContain("/insights/notes/cfb-survivor-trap-spots");
    expect(paths).not.toContain("/insights/notes/mlb-injury-reprice-logic");
    expect(paths).toContain("/insights/doctrine/threshold-discipline");
    for (const pathName of PUBLIC_PRO_PATH_PREFIXES) {
      expect(paths).toContain(pathName);
    }

    expect(paths).not.toContain("/wall-chart/nfl-2026");
    expect(paths).not.toContain("/pro");
    expect(paths).not.toContain("/pro/nfl/overview");
    expect(paths.some((p) => p.startsWith("/api/"))).toBe(false);
    expect(paths.some((p) => p.startsWith("/auth/"))).toBe(false);
    expect(paths.some((p) => p.startsWith("/dev/"))).toBe(false);

    const xml = sitemap();
    expect(xml.length).toBe(entries.length);
    expect(xml[0]?.url).toBe(`${SITE_ORIGIN}/`);
    expect(xml.every((row) => row.url.startsWith(SITE_ORIGIN))).toBe(true);
  });

  it("public metadata includes canonical, Open Graph, and Twitter", () => {
    const meta = publicPageMetadata({
      title: "About",
      description: "Desk copy.",
      path: "/about",
    });
    expect(meta.alternates?.canonical).toBe(`${SITE_ORIGIN}/about`);
    expect(meta.openGraph?.url).toBe(`${SITE_ORIGIN}/about`);
    expect(meta.openGraph?.siteName).toBe("Kos Edge Analytics");
    expect(meta.twitter?.card).toBe("summary");
    expect(meta.twitter).not.toHaveProperty("site");
    expect(meta.robots).toEqual({ index: true, follow: true });
    const ogImages = meta.openGraph?.images;
    const firstOg = Array.isArray(ogImages) ? ogImages[0] : ogImages;
    expect(
      typeof firstOg === "object" && firstOg && "url" in firstOg
        ? firstOg.url
        : firstOg,
    ).toBe("/brand/kosedge-logo.png");
  });

  it("emits Organization + WebSite JSON-LD", () => {
    const ld = organizationJsonLd();
    const graph = ld["@graph"] as Array<Record<string, unknown>>;
    expect(graph.map((node) => node["@type"])).toEqual([
      "Organization",
      "WebSite",
    ]);
    expect(graph[0]?.name).toBe("Kos Edge Analytics");
    expect(graph[1]?.url).toBe(SITE_ORIGIN);
  });

  it("homepage does not statically import the heavy Edge Board client", () => {
    const home = readRel("app/page.tsx");
    expect(home).not.toMatch(/from ["']@\/components\/EdgeBoard["']/);
    expect(home).toContain("HomeEdgePreview");
    const preview = readRel("components/layout/HomeEdgePreview.tsx");
    expect(preview).toContain("CfbEdgeBoardUnavailable");
    expect(preview).toContain("isCfbEdgeBoardCustomerEnabled");
    expect(preview).toContain('() => import("@/components/EdgeBoard")');
  });

  it("Coming Soon Edge Board still fail-closes without assemble bootstrap", () => {
    const board = readRel("app/edge-board/[sport]/page.tsx");
    expect(board).toContain("FootballNumbersUnavailable");
    expect(board).toContain("isFootballPublicNumbersDisabled");
    expect(board).toContain("generateMetadata");
    expect(board).toContain(
      '() => import("@/components/EdgeBoardSportClient")',
    );
  });

  it("root layout ships skip link, JSON-LD, fonts, and OG defaults", () => {
    const layout = readRel("app/layout.tsx");
    expect(layout).toContain("SkipToContent");
    expect(layout).toContain("organizationJsonLd");
    expect(layout).toContain("Bebas_Neue");
    expect(layout).toContain("openGraph");
    expect(layout).toContain("twitter");
    expect(layout).toContain("apple-touch-icon");
    expect(layout).toContain('display: "swap"');
    expect(layout).not.toContain("twitter:site");
    expect(layout).not.toContain("Providers");
    expect(layout).not.toContain("SessionProvider");
    expect(readRel("app/providers.tsx")).toContain("SessionProvider");
    expect(readRel("app/(pro)/pro/layout.tsx")).toContain("Providers");
    expect(readRel("app/auth/layout.tsx")).toContain("Providers");
  });

  it("keeps link color in @layer base so gold CTA text-black can meet contrast", () => {
    const css = readRel("app/globals.css");
    expect(css).toContain("@layer base");
    expect(css).toMatch(/@layer base[\s\S]*\ba \{[\s\S]*color: inherit/);
  });

  it("does not send X-Robots-Tag on allowlisted Pro docs", () => {
    const cfg = readRel("next.config.ts");
    expect(cfg).not.toContain('source: "/pro/:path*"');
    expect(cfg).toContain('source: "/wall-chart/:path*"');
    expect(cfg).toContain('source: "/pro"');
  });

  it("keeps /odds redirecting to NFL", () => {
    expect(readRel("app/odds/page.tsx")).toContain('redirect("/odds/nfl")');
  });

  it("noindexes the NFL wall chart until house numbers are cleared", () => {
    expect(readRel("app/wall-chart/nfl-2026/page.tsx")).toContain(
      "index: false",
    );
    expect(readRel("app/(pro)/pro/nfl/launch-notes/page.tsx")).toContain(
      "publicPageMetadata",
    );
    expect(readRel("app/(pro)/pro/model-transparency/page.tsx")).toContain(
      "publicPageMetadata",
    );
  });
});
