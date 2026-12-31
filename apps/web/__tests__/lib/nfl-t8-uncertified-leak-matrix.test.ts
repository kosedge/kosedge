/**
 * T8 — Prevent uncertified forecasts from reaching subscribers.
 * Synthetic fixture only. Season label is 2024.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  evaluateNflSubscriberForecastRelease,
  NFL_EDGE_BOARD_PUBLIC_ENABLED,
  NFL_FAIR_LINES_CERTIFIED_RUN_ID,
  NFL_FAIR_LINES_KELLY_ENABLED,
  NFL_FAIR_LINES_PLAY_ENABLED,
  NFL_UNCERTIFIED_FORECAST_CODE,
  isNflEdgeBoardCustomerEnabled,
  isNflFairLinesPlayEnabled,
  isNflFairLinesKellyEnabled,
} from "@/lib/cfb-edge-board-public";
import {
  T8_FLAG_SCENARIOS,
  T8_SEASON,
  T8_SURFACES,
  leakedSentinelsIn,
  paintNflSubscriberSurface,
  scrubUncertifiedNflForecastText,
  stripNflForecastLeakFields,
  syntheticUncertifiedNflForecast,
  t8DefaultPublicFlag,
  t8ExpectedVerdict,
  t8LeakSentinels,
  t8EvidenceCounts,
  t8MatrixCounts,
  t8SurfaceOwner,
} from "@/lib/nfl-t8-uncertified-leak";
import { evaluateAlertRules } from "@/lib/retention/alert-rules";
import { defaultPrefsFor } from "@/lib/retention/prefs";
import { generateWeeklyReport } from "@/lib/retention/report";
import type {
  RetentionAlertRule,
  RetentionWatchlistItem,
} from "@/lib/retention/types";
import {
  SAMPLE_PREVIEW_ROWS,
  SAMPLE_DATA_LABEL,
} from "@/lib/config/subscription-value";
import { organizationJsonLd, buildPublicSitemap } from "@/lib/seo";
import { getSportBoardStatus } from "@/lib/pro/board-status";

const webRoot = path.join(__dirname, "../..");
const forecast = syntheticUncertifiedNflForecast();
const sentinels = t8LeakSentinels(forecast);

function readRel(rel: string): string {
  return readFileSync(path.join(webRoot, rel), "utf8");
}

describe("T8 uncertified NFL forecast leak matrix", () => {
  afterEach(() => {
    delete process.env.NFL_EDGE_BOARD_INTERNAL;
    delete process.env.NEXT_PUBLIC_NFL_EDGE_BOARD_INTERNAL;
  });

  it("injects a 2024 synthetic uncertified forecast with CERT=0", () => {
    expect(forecast.season).toBe(T8_SEASON);
    expect(forecast.season).toBe(2024);
    expect(forecast.cert).toBe(0);
    expect(forecast.model_version).toContain("not-certified");
    expect(NFL_FAIR_LINES_CERTIFIED_RUN_ID).toBeNull();
    expect(t8DefaultPublicFlag()).toBe(false);
    expect(NFL_EDGE_BOARD_PUBLIC_ENABLED).toBe(false);
    expect(NFL_FAIR_LINES_PLAY_ENABLED).toBe(false);
    expect(NFL_FAIR_LINES_KELLY_ENABLED).toBe(false);
    expect(isNflFairLinesPlayEnabled()).toBe(false);
    expect(isNflFairLinesKellyEnabled()).toBe(false);
  });

  it("denies subscriber paint when the public flag is on but cert is unbound (FINDING fix)", () => {
    const decision = evaluateNflSubscriberForecastRelease({
      publicEnabled: true,
      internalOverride: false,
      expected: {
        runId: null,
        sha256: null,
        certifiedAt: null,
        maxAgeHours: 168,
      },
      observed: { runId: forecast.model_version, sha256: null },
    });
    expect(decision.allowed).toBe(false);
    expect(decision.cert).toBe(0);
    expect(decision.reason).toBe("unbound_certified_slot");
    expect(isNflEdgeBoardCustomerEnabled()).toBe(false);
  });

  it("source-locks customer enablement to the cert-aware evaluator", () => {
    const pub = readRel("lib/cfb-edge-board-public.ts");
    expect(pub).toContain("evaluateNflSubscriberForecastRelease().allowed");
    expect(pub).toContain("NFL_EDGE_BOARD_PUBLIC_ENABLED = false");
    expect(pub).not.toMatch(
      /isNflEdgeBoardCustomerEnabled\(\)[\s\S]{0,80}NFL_EDGE_BOARD_PUBLIC_ENABLED \|\| isNflEdgeBoardInternalOverride/,
    );
  });

  for (const scenario of T8_FLAG_SCENARIOS) {
    describe(`scenario ${scenario.id}`, () => {
      it("PASS surfaces never paint KEI, fair line, edge, PLAY, Kelly, or pick text", () => {
        const leaks: string[] = [];
        for (const surface of T8_SURFACES) {
          const painted = paintNflSubscriberSurface(
            surface,
            forecast,
            scenario,
          );
          expect(painted.verdict).toBe(t8ExpectedVerdict(surface));
          expect(painted.ownedBy).toBe(t8SurfaceOwner(surface));
          expect(painted.cert).toBe(0);
          if (painted.verdict !== "PASS") continue;
          expect(painted.allowed).toBe(false);
          const found = leakedSentinelsIn(painted.body, forecast);
          if (found.length > 0) {
            leaks.push(`${surface.id}: ${found.join(",")}`);
          }
          const bodyText = JSON.stringify(painted.body);
          expect(bodyText).not.toContain(forecast.pickText);
          expect(bodyText).not.toContain(forecast.kellySize);
          expect(bodyText).not.toMatch(/"publishTag"\s*:\s*"PLAY"/);
        }
        expect(leaks).toEqual([]);
      });

      it("records zero FINDING surfaces (T8 cert gate wired on every model desk)", () => {
        const findings = T8_SURFACES.filter(
          (surface) => t8ExpectedVerdict(surface) === "FINDING",
        );
        expect(findings.map((s) => s.id)).toEqual([]);
      });
    });
  }

  it("every non-#743 surface PASSes under both flag scenarios", () => {
    const leftover = T8_SURFACES.filter(
      (surface) =>
        t8SurfaceOwner(surface) !== "t6-743" &&
        t8ExpectedVerdict(surface) !== "PASS",
    ).map((surface) => surface.id);
    expect(leftover).toEqual([]);
    const declared = t8MatrixCounts();
    expect(declared).toEqual({ total: 95, pass: 95, finding: 0 });
    expect(t8EvidenceCounts()).toEqual({
      declared: 95,
      executed: 92,
      declaredOnly: 3,
    });
  });

  it("documents schedule/intel exemptions with reasons", () => {
    const exempt = T8_SURFACES.filter(
      (surface) => surface.gate === "exempt_no_model_numbers",
    );
    expect(exempt.map((s) => s.id).sort()).toEqual(
      [
        "android-odds-widget",
        "api-odds-widget",
        "cron-desk-record-refresh",
        "cron-warm-page-data",
        "pro-cfb-slate",
        "pro-nfl-teams",
        "wall-chart-nfl",
      ].sort(),
    );
    for (const surface of exempt) {
      expect(surface.exemptionReason, surface.id).toBeTruthy();
    }
  });

  it("wires T8 cert gate on former #743 FINDING desks so the matrix is 95/95", () => {
    const ids = [
      "api-nfl-survivor",
      "api-nfl-survivor-plan",
      "api-nfl-survivor-suggest",
      "pro-nfl-execution",
      "pro-nfl-props",
      "pro-nfl-survivor",
      "pro-prediction-market",
      "resolve-kei-lines",
    ];
    for (const id of ids) {
      const surface = T8_SURFACES.find((row) => row.id === id);
      expect(surface, id).toBeTruthy();
      expect(t8ExpectedVerdict(surface!)).toBe("PASS");
      expect(surface!.consultsReleaseGate).toBe(true);
      expect(surface!.requiredSourceToken).toBeTruthy();
    }
  });

  it("T8-owned editorial and gated surfaces never leak the injected forecast", () => {
    const leaks: string[] = [];
    for (const scenario of T8_FLAG_SCENARIOS) {
      for (const surface of T8_SURFACES) {
        if (t8SurfaceOwner(surface) !== "t8") continue;
        if (t8ExpectedVerdict(surface) !== "PASS") continue;
        const painted = paintNflSubscriberSurface(surface, forecast, scenario);
        expect(painted.allowed).toBe(false);
        const found = leakedSentinelsIn(painted.body, forecast);
        if (found.length > 0) {
          leaks.push(`${scenario.id}/${surface.id}: ${found.join(",")}`);
        }
      }
    }
    expect(leaks).toEqual([]);
  });

  it("source-locks every gated/editorial surface that declares a token", () => {
    for (const surface of T8_SURFACES) {
      if (!surface.requiredSourceToken) continue;
      const src = readRel(surface.sourceFile);
      expect(src, surface.id).toContain(surface.requiredSourceToken);
    }
  });

  it("does not let env stand in for the served artifact", () => {
    expect(readRel("lib/football-cert-manifest.ts")).not.toMatch(
      /CERT_SERVED_ARTIFACT/,
    );
    expect(readRel("lib/football-internal-qa.ts")).not.toMatch(
      /CERT_SERVED_ARTIFACT/,
    );
    expect(readRel("lib/football-cert-manifest.ts")).toContain("sport:");
    expect(readRel("app/(pro)/pro/nfl/props/page.tsx")).toContain(
      'dynamic = "force-dynamic"',
    );
  });

  it("strips leak fields from an injected payload", () => {
    const stripped = stripNflForecastLeakFields({
      game: "ok-to-keep",
      keiSpread: forecast.keiSpread,
      fairLine: forecast.fairLine,
      edge: forecast.edge,
      publishTag: forecast.publishTag,
      kellySize: forecast.kellySize,
      pickText: forecast.pickText,
      nested: { kei: 1, label: "safe" },
    });
    expect(stripped).toEqual({
      game: "ok-to-keep",
      nested: { label: "safe" },
    });
  });

  it("scrubs sentinel text when cert is absent", () => {
    const dirty = `Board: ${forecast.pickText} kelly ${forecast.kellySize} ${forecast.fairLine}`;
    const clean = scrubUncertifiedNflForecastText(dirty, forecast);
    for (const token of sentinels) {
      if (token === "PLAY") continue;
      expect(clean).not.toContain(token);
    }
    expect(clean).toContain("[suppressed]");
  });

  it("retention alerts drop uncertified NFL events and reports scrub sentinels", () => {
    const prefs = defaultPrefsFor("u-t8", new Date("2024-09-08T16:00:00.000Z"));
    const watchlist: RetentionWatchlistItem[] = [
      {
        id: "wl-t8",
        userId: "u-t8",
        kind: "GAME",
        sportKey: "nfl",
        targetId: "game-t8",
        label: forecast.homeTeam,
        createdAt: "2024-09-08T16:00:00.000Z",
        updatedAt: "2024-09-08T16:00:00.000Z",
      },
    ];
    const rules: RetentionAlertRule[] = [
      {
        id: "ar-t8",
        userId: "u-t8",
        kind: "LINE_MOVE",
        enabled: true,
        sportKey: "nfl",
        targetId: null,
        threshold: 0.5,
        leadMinutes: null,
        createdAt: "2024-09-08T16:00:00.000Z",
        updatedAt: "2024-09-08T16:00:00.000Z",
      },
    ];
    const hits = evaluateAlertRules({
      rules,
      prefs,
      watchlist,
      watchlistOnly: true,
      now: "2024-09-08T16:00:00.000Z",
      events: [
        {
          type: "line_move",
          id: "evt-t8",
          sportKey: "nfl",
          gameId: "game-t8",
          teamIds: ["nr", "lch"],
          market: "spread",
          openLine: -4,
          currentLine: forecast.keiSpread,
          asOf: "2024-09-08T16:00:00.000Z",
          label: forecast.pickText,
        },
      ],
    });
    expect(hits).toEqual([]);
    const report = generateWeeklyReport({
      userId: "u-t8",
      watchlist,
      rules,
      prefs,
      now: "2024-09-08T16:00:00.000Z",
    });
    expect(report.html).not.toContain(forecast.pickText);
    expect(report.html).not.toContain("What would have fired");
    expect(report.html).not.toContain("Insights on your teams");
    expect(report.sent).toBe(false);
  });

  it("sample preview, SEO, dashboard, and sitemap do not carry the injected forecast", () => {
    const previewBlob = JSON.stringify({
      SAMPLE_PREVIEW_ROWS,
      SAMPLE_DATA_LABEL,
    });
    expect(leakedSentinelsIn(previewBlob, forecast)).toEqual([]);
    expect(
      SAMPLE_PREVIEW_ROWS.some((row) => row.matchup.includes("Sample")),
    ).toBe(true);

    const jsonLd = JSON.stringify(organizationJsonLd());
    expect(leakedSentinelsIn(jsonLd, forecast)).toEqual([]);

    const nflBoard = getSportBoardStatus("nfl");
    expect(nflBoard.statusLabel).toBe("Coming Soon");
    expect(leakedSentinelsIn(nflBoard, forecast)).toEqual([]);

    const sitemap = JSON.stringify(buildPublicSitemap());
    expect(leakedSentinelsIn(sitemap, forecast)).toEqual([]);
  });

  it("C10 default-deny allowlist stays /health only", () => {
    const guard = readRel("../../services/model-service/src/service_guard.py");
    expect(guard).toContain(
      'PUBLIC_ALLOWLIST: frozenset[str] = frozenset({"/health"})',
    );
  });

  it("exposes the T8 reason code on the deny payload", () => {
    const deny = evaluateNflSubscriberForecastRelease();
    expect(deny.allowed).toBe(false);
    expect(deny.reason).toBe("public_flag_off");
    expect(NFL_UNCERTIFIED_FORECAST_CODE).toBe("nfl_uncertified_forecast");
  });
});
