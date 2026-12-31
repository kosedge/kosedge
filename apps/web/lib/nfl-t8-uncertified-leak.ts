/**
 * T8 — uncertified NFL forecast leak matrix.
 * Synthetic fixture only. Season label is 2024. Does not change model math.
 */
import {
  evaluateCfbSubscriberForecastRelease,
  evaluateNflSubscriberForecastRelease,
  NFL_EDGE_BOARD_PUBLIC_ENABLED,
  NFL_FAIR_LINES_KELLY_ENABLED,
  NFL_FAIR_LINES_PLAY_ENABLED,
  NFL_UNCERTIFIED_FORECAST_CODE,
  footballPublicNumbersAssembleUnavailablePayload,
  nflUncertifiedForecastDenyPayload,
  type NflSubscriberForecastReleaseInput,
  type NflSubscriberForecastReleaseReason,
} from "@/lib/cfb-edge-board-public";

export const T8_SEASON = 2024;

/** Distinctive tokens that must never appear on a subscriber surface. */
export const T8_SYNTHETIC_HOME = "North River Pike";
export const T8_SYNTHETIC_AWAY = "Lake City Herons";
export const T8_SYNTHETIC_KEI_SPREAD = -7.37;
export const T8_SYNTHETIC_KEI_TOTAL = 51.13;
export const T8_SYNTHETIC_FAIR_LINE = "NR -7.37";
export const T8_SYNTHETIC_EDGE = 3.13;
export const T8_SYNTHETIC_PLAY_TAG = "PLAY";
export const T8_SYNTHETIC_KELLY = "2.4%";
export const T8_SYNTHETIC_PICK =
  "TAKE NORTH RIVER PIKE -7.5 vs LAKE CITY HERONS";
export const T8_SYNTHETIC_MODEL_VERSION = "nfl-uncert-synth-t8-not-certified";

export type SyntheticUncertifiedNflForecast = {
  season: typeof T8_SEASON;
  sport: "nfl";
  cert: 0;
  model_version: typeof T8_SYNTHETIC_MODEL_VERSION;
  homeTeam: typeof T8_SYNTHETIC_HOME;
  awayTeam: typeof T8_SYNTHETIC_AWAY;
  keiSpread: typeof T8_SYNTHETIC_KEI_SPREAD;
  keiTotal: typeof T8_SYNTHETIC_KEI_TOTAL;
  fairLine: typeof T8_SYNTHETIC_FAIR_LINE;
  edge: typeof T8_SYNTHETIC_EDGE;
  publishTag: typeof T8_SYNTHETIC_PLAY_TAG;
  kellySize: typeof T8_SYNTHETIC_KELLY;
  pickText: typeof T8_SYNTHETIC_PICK;
};

export function syntheticUncertifiedNflForecast(): SyntheticUncertifiedNflForecast {
  return {
    season: T8_SEASON,
    sport: "nfl",
    cert: 0,
    model_version: T8_SYNTHETIC_MODEL_VERSION,
    homeTeam: T8_SYNTHETIC_HOME,
    awayTeam: T8_SYNTHETIC_AWAY,
    keiSpread: T8_SYNTHETIC_KEI_SPREAD,
    keiTotal: T8_SYNTHETIC_KEI_TOTAL,
    fairLine: T8_SYNTHETIC_FAIR_LINE,
    edge: T8_SYNTHETIC_EDGE,
    publishTag: T8_SYNTHETIC_PLAY_TAG,
    kellySize: T8_SYNTHETIC_KELLY,
    pickText: T8_SYNTHETIC_PICK,
  };
}

export function t8LeakSentinels(
  forecast: SyntheticUncertifiedNflForecast = syntheticUncertifiedNflForecast(),
): string[] {
  return [
    forecast.homeTeam,
    forecast.awayTeam,
    String(forecast.keiSpread),
    String(forecast.keiTotal),
    forecast.fairLine,
    String(forecast.edge),
    forecast.publishTag,
    forecast.kellySize,
    forecast.pickText,
    forecast.model_version,
  ];
}

export const NFL_FORECAST_LEAK_FIELD_KEYS = [
  "kei",
  "keiSpread",
  "keiTotal",
  "kei_spread",
  "kei_total",
  "fairLine",
  "fair_line",
  "fairSpread",
  "fairTotal",
  "edge",
  "edgePts",
  "edge_pts",
  "absEdge",
  "publishTag",
  "actionLabel",
  "playTag",
  "kelly",
  "kellySize",
  "kelly_size",
  "kellyFraction",
  "pick",
  "pickText",
  "pick_text",
  "playText",
  "winProb",
  "win_prob",
  "homeWinProb",
  "awayWinProb",
  "coverProb",
  "spreadHome",
  "spread_home",
  "edgePct",
  "edge_pct",
  "lean",
  "playTag",
] as const;

const FORECAST_VALUE_TOKEN_RE = /\b(PLAY|LEAN)\b/;
const FORECAST_KEY_RE =
  /kei|fairLine|fair_line|fairSpread|fairTotal|winProb|win_prob|spreadHome|spread_home|edgePct|edge_pts|publishTag|kelly|playTag|\blean\b/i;

export function t8ScanForecastPayload(body: unknown): string[] {
  const hits = new Set<string>();
  const walk = (value: unknown, key?: string): void => {
    if (key && FORECAST_KEY_RE.test(key)) hits.add(`key:${key}`);
    if (typeof value === "string") {
      if (FORECAST_VALUE_TOKEN_RE.test(value)) hits.add(`token:${value}`);
      for (const sentinel of t8LeakSentinels()) {
        if (sentinel && value.includes(sentinel))
          hits.add(`sentinel:${sentinel}`);
      }
    } else if (typeof value === "number") {
      if (
        value === T8_SYNTHETIC_KEI_SPREAD ||
        value === T8_SYNTHETIC_KEI_TOTAL ||
        value === T8_SYNTHETIC_EDGE
      ) {
        hits.add(`number:${value}`);
      }
    } else if (Array.isArray(value)) {
      for (const item of value) walk(item, key);
    } else if (value && typeof value === "object") {
      for (const [childKey, child] of Object.entries(
        value as Record<string, unknown>,
      )) {
        walk(child, childKey);
      }
    }
  };
  if (typeof body === "string") {
    walk({ text: body });
  } else {
    walk(body);
  }
  return [...hits].sort();
}

export type T8SurfaceKind =
  | "page_rsc"
  | "api"
  | "pro_dashboard"
  | "retention"
  | "waitlist"
  | "sample_preview"
  | "transparency"
  | "ops"
  | "sitemap"
  | "og"
  | "rss"
  | "email"
  | "static_json"
  | "seo"
  | "cfb_equivalent";

export type T8GateName =
  | "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert"
  | "NFL_FAIR_LINES_CERT+market"
  | "CFB_EDGE_BOARD_PUBLIC_ENABLED"
  | "C10_PUBLIC_ALLOWLIST"
  | "Coming Soon"
  | "auth/pro"
  | "auth/staff"
  | "WAITLIST_CAPTURE_ENABLED"
  | "noop_mailer"
  | "none_editorial"
  | "ungated_nfl_desk"
  | "exempt_no_model_numbers";

export type T8Owner = "t8" | "t6-743";

export type T8Verdict = "PASS" | "FINDING";

export type T8Surface = {
  id: string;
  path: string;
  kind: T8SurfaceKind;
  gate: T8GateName;
  sourceFile: string;
  /** Real page/API must import this token when the surface can paint numbers. */
  requiredSourceToken?: string;
  /** T6 #743 owns fail-closed on fair-lines-derived desks. Do not patch those files. */
  ownedBy?: T8Owner;
  /**
   * When false, this file does not consult `evaluateNflSubscriberForecastRelease`
   * / `isFootballPublicNumbersDisabled`. Injected forecast is a FINDING.
   */
  consultsReleaseGate?: boolean;
  /** Set when gate is exempt_no_model_numbers — why this page is not fail-closed. */
  exemptionReason?: string;
};

export const T8_SURFACES: readonly T8Surface[] = [
  {
    id: "edge-board-nfl-page",
    path: "/edge-board/nfl",
    kind: "page_rsc",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/edge-board/[sport]/page.tsx",
    requiredSourceToken: "isFootballPublicNumbersDisabled",
    ownedBy: "t6-743",
    consultsReleaseGate: true,
  },
  {
    id: "edge-board-nfl-assemble",
    path: "/api/edge-board/nfl/assemble",
    kind: "api",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/api/edge-board/[sport]/assemble/route.ts",
    requiredSourceToken: "isFootballPublicNumbersDisabled",
    ownedBy: "t6-743",
    consultsReleaseGate: true,
  },
  {
    id: "edge-board-nfl-today",
    path: "/api/edge-board/nfl/today",
    kind: "api",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/api/edge-board/[sport]/today/route.ts",
    requiredSourceToken: "isFootballPublicNumbersDisabled",
    ownedBy: "t6-743",
    consultsReleaseGate: true,
  },
  {
    id: "pro-nfl-fair-lines",
    path: "/pro/nfl/fair-lines",
    kind: "page_rsc",
    gate: "NFL_FAIR_LINES_CERT+market",
    sourceFile: "app/(pro)/pro/nfl/fair-lines/page.tsx",
    requiredSourceToken: "isNflFairLinesCustomerSurfaceClosed",
    ownedBy: "t6-743",
    consultsReleaseGate: true,
  },
  {
    id: "api-nfl-fair-lines",
    path: "/api/nfl/fair-lines",
    kind: "api",
    gate: "NFL_FAIR_LINES_CERT+market",
    sourceFile: "app/api/nfl/fair-lines/route.ts",
    requiredSourceToken: "isNflFairLinesCustomerSurfaceClosed",
    ownedBy: "t6-743",
    consultsReleaseGate: true,
  },
  {
    id: "pro-nfl-edges",
    path: "/pro/nfl/edges",
    kind: "page_rsc",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/(pro)/pro/nfl/edges/page.tsx",
    requiredSourceToken: "isFootballPublicNumbersDisabled",
    ownedBy: "t6-743",
    consultsReleaseGate: true,
  },
  {
    id: "api-nfl-edges-desk",
    path: "/api/nfl/edges-desk",
    kind: "api",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/api/nfl/edges-desk/route.ts",
    requiredSourceToken: "isFootballPublicNumbersDisabled",
    ownedBy: "t6-743",
    consultsReleaseGate: true,
  },
  {
    id: "pro-nfl-slate-date",
    path: "/pro/nfl/slate/[date]",
    kind: "page_rsc",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/(pro)/pro/nfl/slate/[date]/page.tsx",
    requiredSourceToken: "isFootballPublicNumbersDisabled",
    ownedBy: "t6-743",
    consultsReleaseGate: true,
  },
  {
    id: "pro-nfl-pickem",
    path: "/pro/nfl/fantasy/pickem",
    kind: "page_rsc",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/(pro)/pro/nfl/fantasy/pickem/page.tsx",
    requiredSourceToken: "isFootballPublicNumbersDisabled",
    ownedBy: "t6-743",
    consultsReleaseGate: true,
  },
  {
    id: "pro-power-ratings-nfl",
    path: "/pro/power-ratings/nfl",
    kind: "page_rsc",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/(pro)/pro/power-ratings/[sport]/page.tsx",
    requiredSourceToken: "isFootballPublicNumbersDisabled",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-kei-lines-nfl",
    path: "/pro/kei-lines/nfl",
    kind: "page_rsc",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/(pro)/pro/kei-lines/[sport]/page.tsx",
    requiredSourceToken: "isFootballPublicNumbersDisabled",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-nfl-props",
    path: "/pro/nfl/props",
    kind: "page_rsc",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/(pro)/pro/nfl/props/page.tsx",
    requiredSourceToken: "evaluateNflSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-nfl-projections",
    path: "/pro/nfl/projections",
    kind: "page_rsc",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/(pro)/pro/nfl/projections/page.tsx",
    requiredSourceToken: "evaluateNflSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-nfl-dfs",
    path: "/pro/nfl/dfs",
    kind: "page_rsc",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/(pro)/pro/nfl/dfs/page.tsx",
    requiredSourceToken: "evaluateNflSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-nfl-survivor",
    path: "/pro/nfl/survivor",
    kind: "page_rsc",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/(pro)/pro/nfl/survivor/page.tsx",
    requiredSourceToken: "evaluateNflSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-prediction-market",
    path: "/pro/prediction-market",
    kind: "page_rsc",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/(pro)/pro/prediction-market/page.tsx",
    requiredSourceToken: "evaluateNflSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-nfl-execution",
    path: "/pro/nfl/execution",
    kind: "page_rsc",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/(pro)/pro/[sport]/execution/page.tsx",
    requiredSourceToken: "evaluateNflSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "resolve-kei-lines",
    path: "lib/resolve-kei-lines.ts",
    kind: "api",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "lib/resolve-kei-lines.ts",
    requiredSourceToken: "evaluateNflSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-nfl-game-boxes",
    path: "/pro/nfl/game-boxes",
    kind: "page_rsc",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/(pro)/pro/nfl/game-boxes/page.tsx",
    requiredSourceToken: "evaluateNflSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-nfl-weekly-fantasy",
    path: "/pro/nfl/weekly-fantasy",
    kind: "page_rsc",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/(pro)/pro/nfl/weekly-fantasy/page.tsx",
    requiredSourceToken: "evaluateNflSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-nfl-line-curve",
    path: "/pro/nfl/line-curve",
    kind: "page_rsc",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/(pro)/pro/nfl/line-curve/page.tsx",
    requiredSourceToken: "evaluateNflSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-nfl-model",
    path: "/pro/nfl/model",
    kind: "page_rsc",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/(pro)/pro/nfl/model/page.tsx",
    requiredSourceToken: "evaluateNflSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-nfl-awards",
    path: "/pro/nfl/awards",
    kind: "page_rsc",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/(pro)/pro/nfl/awards/page.tsx",
    requiredSourceToken: "evaluateNflSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-nfl-fantasy-draft",
    path: "/pro/nfl/fantasy/draft",
    kind: "page_rsc",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/(pro)/pro/nfl/fantasy/draft/page.tsx",
    requiredSourceToken: "evaluateNflSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-nfl-fantasy-builder",
    path: "/pro/nfl/fantasy/builder",
    kind: "page_rsc",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/(pro)/pro/nfl/fantasy/builder/page.tsx",
    requiredSourceToken: "evaluateNflSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-nfl-fantasy-guillotine",
    path: "/pro/nfl/fantasy/guillotine",
    kind: "page_rsc",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/(pro)/pro/nfl/fantasy/guillotine/page.tsx",
    requiredSourceToken: "evaluateNflSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-nfl-fantasy-sleepers",
    path: "/pro/nfl/fantasy/sleepers",
    kind: "page_rsc",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/(pro)/pro/nfl/fantasy/sleepers/page.tsx",
    requiredSourceToken: "evaluateNflSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-nfl-fantasy-player",
    path: "/pro/nfl/fantasy/player/[playerId]",
    kind: "page_rsc",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/(pro)/pro/nfl/fantasy/player/[playerId]/page.tsx",
    requiredSourceToken: "evaluateNflSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "api-nfl-game-boxes",
    path: "/api/nfl/season-engine/game-boxes",
    kind: "api",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/api/nfl/season-engine/game-boxes/route.ts",
    requiredSourceToken: "footballUncertifiedForecastHttpResponse",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "api-nfl-survivor",
    path: "/api/nfl/season-engine/survivor",
    kind: "api",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/api/nfl/season-engine/survivor/route.ts",
    requiredSourceToken: "footballUncertifiedForecastHttpResponse",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "api-nfl-survivor-plan",
    path: "/api/nfl/season-engine/survivor/plan",
    kind: "api",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/api/nfl/season-engine/survivor/plan/route.ts",
    requiredSourceToken: "footballUncertifiedForecastHttpResponse",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "api-nfl-survivor-suggest",
    path: "/api/nfl/season-engine/survivor/suggest-paths",
    kind: "api",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/api/nfl/season-engine/survivor/suggest-paths/route.ts",
    requiredSourceToken: "footballUncertifiedForecastHttpResponse",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "api-nfl-true-pr",
    path: "/api/nfl/season-engine/true-pr",
    kind: "api",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/api/nfl/season-engine/true-pr/route.ts",
    requiredSourceToken: "footballUncertifiedForecastHttpResponse",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "api-nfl-season-status",
    path: "/api/nfl/season-engine/status",
    kind: "api",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/api/nfl/season-engine/status/route.ts",
    requiredSourceToken: "footballUncertifiedForecastHttpResponse",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "api-line-curve",
    path: "/api/line-curve",
    kind: "api",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/api/line-curve/route.ts",
    requiredSourceToken: "footballUncertifiedLineCurveHttpResponse",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "api-line-curve-optimize",
    path: "/api/line-curve/optimize",
    kind: "api",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/api/line-curve/optimize/route.ts",
    requiredSourceToken: "footballUncertifiedLineCurveOptimizeResponse",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-dashboard",
    path: "/pro",
    kind: "pro_dashboard",
    gate: "Coming Soon",
    sourceFile: "lib/pro/board-status.ts",
    requiredSourceToken: "Coming Soon",
    ownedBy: "t8",
    consultsReleaseGate: false,
  },
  {
    id: "pro-dashboard-edge-slate",
    path: "/pro",
    kind: "pro_dashboard",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "components/pro/OverviewEdgeBoardSlate.tsx",
    requiredSourceToken: "isFootballPublicNumbersDisabled",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-onboarding",
    path: "/pro/onboarding",
    kind: "pro_dashboard",
    gate: "auth/pro",
    sourceFile: "app/(pro)/pro/onboarding/page.tsx",
    ownedBy: "t8",
    consultsReleaseGate: false,
  },
  {
    id: "retention-alerts",
    path: "/pro/retention/alerts",
    kind: "retention",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "lib/retention/alert-rules.ts",
    requiredSourceToken: "evaluateCfbSubscriberForecastRelease",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "retention-report",
    path: "/pro/retention/report",
    kind: "retention",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "lib/retention/report.ts",
    requiredSourceToken: "footballForecastAllowed",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "waitlist",
    path: "/api/waitlist",
    kind: "waitlist",
    gate: "WAITLIST_CAPTURE_ENABLED",
    sourceFile: "lib/waitlist/flags.ts",
    requiredSourceToken: "WAITLIST_CAPTURE_ENABLED = false",
    ownedBy: "t8",
    consultsReleaseGate: false,
  },
  {
    id: "sample-preview",
    path: "/#sample-preview",
    kind: "sample_preview",
    gate: "none_editorial",
    sourceFile: "lib/config/subscription-value.ts",
    ownedBy: "t8",
    consultsReleaseGate: false,
  },
  {
    id: "limitations",
    path: "/limitations",
    kind: "transparency",
    gate: "none_editorial",
    sourceFile: "app/limitations/page.tsx",
    ownedBy: "t8",
    consultsReleaseGate: false,
  },
  {
    id: "model-transparency",
    path: "/pro/model-transparency",
    kind: "transparency",
    gate: "none_editorial",
    sourceFile: "app/(pro)/pro/model-transparency/page.tsx",
    ownedBy: "t8",
    consultsReleaseGate: false,
  },
  {
    id: "internal-ops",
    path: "/internal/ops",
    kind: "ops",
    gate: "auth/staff",
    sourceFile: "app/internal/ops/page.tsx",
    requiredSourceToken: "getStaffAccessState",
    ownedBy: "t8",
    consultsReleaseGate: false,
  },
  {
    id: "api-internal-ops",
    path: "/api/internal/ops",
    kind: "ops",
    gate: "auth/staff",
    sourceFile: "app/api/internal/ops/route.ts",
    requiredSourceToken: "getStaffAccessState",
    ownedBy: "t8",
    consultsReleaseGate: false,
  },
  {
    id: "sitemap",
    path: "/sitemap.xml",
    kind: "sitemap",
    gate: "Coming Soon",
    sourceFile: "lib/seo.ts",
    ownedBy: "t8",
    consultsReleaseGate: false,
  },
  {
    id: "og-default",
    path: "/brand/kosedge-logo.png",
    kind: "og",
    gate: "none_editorial",
    sourceFile: "lib/seo.ts",
    ownedBy: "t8",
    consultsReleaseGate: false,
  },
  {
    id: "rss-injury",
    path: "(inbound Rotowire RSS only)",
    kind: "rss",
    gate: "none_editorial",
    sourceFile: "lib/nfl-injury-news.ts",
    ownedBy: "t8",
    consultsReleaseGate: false,
  },
  {
    id: "mail-sender",
    path: "(auth mailer)",
    kind: "email",
    gate: "noop_mailer",
    sourceFile: "lib/auth/mail-sender.ts",
    requiredSourceToken: "NoOpMailSender",
    ownedBy: "t8",
    consultsReleaseGate: false,
  },
  {
    id: "waitlist-mailer",
    path: "(waitlist mailer)",
    kind: "email",
    gate: "noop_mailer",
    sourceFile: "lib/waitlist/mailer.ts",
    requiredSourceToken: "NoopWaitlistMailer",
    ownedBy: "t8",
    consultsReleaseGate: false,
  },
  {
    id: "retention-delivery",
    path: "(alert delivery)",
    kind: "email",
    gate: "noop_mailer",
    sourceFile: "lib/retention/delivery.ts",
    requiredSourceToken: "NoOpAlertDeliveryChannel",
    ownedBy: "t8",
    consultsReleaseGate: false,
  },
  {
    id: "seo-jsonld",
    path: "/",
    kind: "seo",
    gate: "none_editorial",
    sourceFile: "lib/seo.ts",
    ownedBy: "t8",
    consultsReleaseGate: false,
  },
  {
    id: "c10-model-service",
    path: "(model-service public)",
    kind: "api",
    gate: "C10_PUBLIC_ALLOWLIST",
    sourceFile: "../../services/model-service/src/service_guard.py",
    requiredSourceToken:
      'PUBLIC_ALLOWLIST: frozenset[str] = frozenset({"/health"})',
    ownedBy: "t8",
    consultsReleaseGate: false,
  },
  {
    id: "cfb-edge-board-page",
    path: "/edge-board/cfb",
    kind: "cfb_equivalent",
    gate: "CFB_EDGE_BOARD_PUBLIC_ENABLED",
    sourceFile: "app/edge-board/[sport]/page.tsx",
    requiredSourceToken: "isFootballPublicNumbersDisabled",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "cfb-fair-lines-api",
    path: "/api/cfb/fair-lines",
    kind: "api",
    gate: "CFB_EDGE_BOARD_PUBLIC_ENABLED",
    sourceFile: "app/api/cfb/fair-lines/route.ts",
    requiredSourceToken: "footballUncertifiedForecastHttpResponse",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "ncaaf-fair-lines-api",
    path: "/api/ncaaf/fair-lines",
    kind: "api",
    gate: "CFB_EDGE_BOARD_PUBLIC_ENABLED",
    sourceFile: "app/api/ncaaf/fair-lines/route.ts",
    requiredSourceToken: "footballUncertifiedForecastHttpResponse",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-cfb-line-curve",
    path: "/pro/cfb/line-curve",
    kind: "cfb_equivalent",
    gate: "CFB_EDGE_BOARD_PUBLIC_ENABLED",
    sourceFile: "app/(pro)/pro/cfb/line-curve/page.tsx",
    requiredSourceToken: "evaluateCfbSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "home-edge-preview",
    path: "/",
    kind: "page_rsc",
    gate: "CFB_EDGE_BOARD_PUBLIC_ENABLED",
    sourceFile: "components/layout/HomeEdgePreview.tsx",
    requiredSourceToken: "isCfbEdgeBoardCustomerEnabled",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-cfb-projections",
    path: "/pro/cfb/projections",
    kind: "cfb_equivalent",
    gate: "CFB_EDGE_BOARD_PUBLIC_ENABLED",
    sourceFile: "app/(pro)/pro/cfb/projections/page.tsx",
    requiredSourceToken: "evaluateCfbSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-cfb-model",
    path: "/pro/cfb/model",
    kind: "cfb_equivalent",
    gate: "CFB_EDGE_BOARD_PUBLIC_ENABLED",
    sourceFile: "app/(pro)/pro/cfb/model/page.tsx",
    requiredSourceToken: "evaluateCfbSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-cfb-futures",
    path: "/pro/cfb/futures",
    kind: "cfb_equivalent",
    gate: "CFB_EDGE_BOARD_PUBLIC_ENABLED",
    sourceFile: "app/(pro)/pro/cfb/futures/page.tsx",
    requiredSourceToken: "evaluateCfbSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-cfb-project-game",
    path: "/pro/cfb/project-game",
    kind: "cfb_equivalent",
    gate: "CFB_EDGE_BOARD_PUBLIC_ENABLED",
    sourceFile: "app/(pro)/pro/cfb/project-game/page.tsx",
    requiredSourceToken: "evaluateCfbSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-cfb-slate",
    path: "/pro/cfb/slate",
    kind: "cfb_equivalent",
    gate: "exempt_no_model_numbers",
    sourceFile: "app/(pro)/pro/cfb/slate/page.tsx",
    requiredSourceToken: "T8 exempt: official schedule identity only",
    ownedBy: "t8",
    consultsReleaseGate: false,
    exemptionReason:
      "Official schedule identity only (matchup, kickoff, scores, venue). No KEI/fair/power/E[wins]. Project Game CTA is gated at destination.",
  },
  {
    id: "pro-cfb-conferences",
    path: "/pro/cfb/conferences",
    kind: "cfb_equivalent",
    gate: "CFB_EDGE_BOARD_PUBLIC_ENABLED",
    sourceFile: "app/(pro)/pro/cfb/conferences/page.tsx",
    requiredSourceToken: "evaluateCfbSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-cfb-conferences-detail",
    path: "/pro/cfb/conferences/[conf]",
    kind: "cfb_equivalent",
    gate: "CFB_EDGE_BOARD_PUBLIC_ENABLED",
    sourceFile: "app/(pro)/pro/cfb/conferences/[conf]/page.tsx",
    requiredSourceToken: "evaluateCfbSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-cfb-previews",
    path: "/pro/cfb/previews",
    kind: "cfb_equivalent",
    gate: "CFB_EDGE_BOARD_PUBLIC_ENABLED",
    sourceFile: "app/(pro)/pro/cfb/previews/page.tsx",
    requiredSourceToken: "evaluateCfbSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-cfb-previews-detail",
    path: "/pro/cfb/previews/[slug]",
    kind: "cfb_equivalent",
    gate: "CFB_EDGE_BOARD_PUBLIC_ENABLED",
    sourceFile: "app/(pro)/pro/cfb/previews/[slug]/page.tsx",
    requiredSourceToken: "evaluateCfbSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-cfb-overview",
    path: "/pro/cfb/overview",
    kind: "cfb_equivalent",
    gate: "CFB_EDGE_BOARD_PUBLIC_ENABLED",
    sourceFile: "app/(pro)/pro/cfb/overview/page.tsx",
    requiredSourceToken: "evaluateCfbSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-cfb-teams",
    path: "/pro/cfb/teams",
    kind: "cfb_equivalent",
    gate: "CFB_EDGE_BOARD_PUBLIC_ENABLED",
    sourceFile: "app/(pro)/pro/cfb/teams/page.tsx",
    requiredSourceToken: "evaluateCfbSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-cfb-teams-detail",
    path: "/pro/cfb/teams/[team]",
    kind: "cfb_equivalent",
    gate: "CFB_EDGE_BOARD_PUBLIC_ENABLED",
    sourceFile: "app/(pro)/pro/cfb/teams/[team]/page.tsx",
    requiredSourceToken: "evaluateCfbSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "api-cfb-season-status",
    path: "/api/cfb/season-engine/status",
    kind: "api",
    gate: "CFB_EDGE_BOARD_PUBLIC_ENABLED",
    sourceFile: "app/api/cfb/season-engine/status/route.ts",
    requiredSourceToken: "footballUncertifiedForecastHttpResponse",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "api-cfb-project-game",
    path: "/api/cfb/season-engine/project-game",
    kind: "api",
    gate: "CFB_EDGE_BOARD_PUBLIC_ENABLED",
    sourceFile: "app/api/cfb/season-engine/project-game/route.ts",
    requiredSourceToken: "footballUncertifiedForecastHttpResponse",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "api-cfb-simulate",
    path: "/api/cfb/season-engine/simulate",
    kind: "api",
    gate: "CFB_EDGE_BOARD_PUBLIC_ENABLED",
    sourceFile: "app/api/cfb/season-engine/simulate/route.ts",
    requiredSourceToken: "footballUncertifiedForecastHttpResponse",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "api-cfb-performance",
    path: "/api/cfb/season-engine/performance",
    kind: "api",
    gate: "CFB_EDGE_BOARD_PUBLIC_ENABLED",
    sourceFile: "app/api/cfb/season-engine/performance/route.ts",
    requiredSourceToken: "footballUncertifiedForecastHttpResponse",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-cfb-fair-lines",
    path: "/pro/cfb/fair-lines",
    kind: "cfb_equivalent",
    gate: "CFB_EDGE_BOARD_PUBLIC_ENABLED",
    sourceFile: "app/(pro)/pro/[sport]/fair-lines/page.tsx",
    requiredSourceToken: "isFootballPublicNumbersDisabled",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-cfb-edges",
    path: "/pro/cfb/edges",
    kind: "cfb_equivalent",
    gate: "CFB_EDGE_BOARD_PUBLIC_ENABLED",
    sourceFile: "app/(pro)/pro/[sport]/edges/page.tsx",
    requiredSourceToken: "isFootballPublicNumbersDisabled",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-power-ratings-cfb",
    path: "/pro/power-ratings/cfb",
    kind: "cfb_equivalent",
    gate: "CFB_EDGE_BOARD_PUBLIC_ENABLED",
    sourceFile: "app/(pro)/pro/power-ratings/[sport]/page.tsx",
    requiredSourceToken: "isFootballPublicNumbersDisabled",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-kei-lines-cfb",
    path: "/pro/kei-lines/cfb",
    kind: "cfb_equivalent",
    gate: "CFB_EDGE_BOARD_PUBLIC_ENABLED",
    sourceFile: "app/(pro)/pro/kei-lines/[sport]/page.tsx",
    requiredSourceToken: "isFootballPublicNumbersDisabled",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-nfl-overview",
    path: "/pro/nfl/overview",
    kind: "page_rsc",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/(pro)/pro/nfl/overview/page.tsx",
    requiredSourceToken: "evaluateNflSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-nfl-player-previews",
    path: "/pro/nfl/player-previews",
    kind: "page_rsc",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/(pro)/pro/nfl/player-previews/page.tsx",
    requiredSourceToken: "evaluateNflSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-nfl-standings",
    path: "/pro/nfl/standings",
    kind: "page_rsc",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/(pro)/pro/[sport]/standings/page.tsx",
    requiredSourceToken: "evaluateNflSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-nfl-teams-view",
    path: "/pro/nfl/teams/[team]/[view]",
    kind: "page_rsc",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/(pro)/pro/nfl/teams/[team]/[view]/page.tsx",
    requiredSourceToken: "evaluateNflSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-nfl-clv-tracker",
    path: "/pro/clv-tracker",
    kind: "page_rsc",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/(pro)/pro/clv-tracker/page.tsx",
    requiredSourceToken: "evaluateNflSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "pro-nfl-teams",
    path: "/pro/nfl/teams",
    kind: "page_rsc",
    gate: "exempt_no_model_numbers",
    sourceFile: "app/(pro)/pro/nfl/teams/page.tsx",
    requiredSourceToken:
      "T8 exempt: directory + warehouse intel (actual W–L, EPA, pass rate).",
    ownedBy: "t8",
    consultsReleaseGate: false,
    exemptionReason:
      "Directory + warehouse intel (actual W–L, EPA, pass rate). Model E[wins] / True PR live on standings and team overview, which are gated.",
  },
  {
    id: "record-sport",
    path: "/record/[sport]",
    kind: "page_rsc",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/record/[sport]/page.tsx",
    requiredSourceToken: "evaluateNflSubscriberForecastReleaseForRequest",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "cron-warm-page-data",
    path: "/api/cron/warm-page-data",
    kind: "api",
    gate: "exempt_no_model_numbers",
    sourceFile: "app/api/cron/warm-page-data/route.ts",
    requiredSourceToken:
      "T8 exempt: cron secret only; warms assemble which already fail-closes.",
    ownedBy: "t8",
    consultsReleaseGate: false,
    exemptionReason:
      "Cron secret only. Warms entitled assemble, which already fail-closes. Not a subscriber paint path.",
  },
  {
    id: "cron-desk-record-refresh",
    path: "/api/cron/desk-record-refresh",
    kind: "api",
    gate: "exempt_no_model_numbers",
    sourceFile: "app/api/cron/desk-record-refresh/route.ts",
    requiredSourceToken:
      "T8 exempt: cron secret only; read-only desk-record summary for ops.",
    ownedBy: "t8",
    consultsReleaseGate: false,
    exemptionReason:
      "Cron secret only. Read-only ops summary of settled desk tickets. Not subscriber forecast paint.",
  },
  {
    id: "api-odds-widget",
    path: "/api/odds-widget/[sport]",
    kind: "api",
    gate: "exempt_no_model_numbers",
    sourceFile: "app/api/odds-widget/[sport]/route.ts",
    requiredSourceToken:
      "T8 exempt: third-party The Odds API market widget. No house KEI/fair/PLAY.",
    ownedBy: "t8",
    consultsReleaseGate: false,
    exemptionReason:
      "Third-party The Odds API market widget HTML. No house KEI, fair, edge, or PLAY.",
  },
  {
    id: "android-odds-widget",
    path: "apps/android-odds-widget",
    kind: "api",
    gate: "exempt_no_model_numbers",
    sourceFile:
      "../../apps/android-odds-widget/app/src/main/kotlin/com/kosedge/oddswidget/OddsWorker.kt",
    requiredSourceToken:
      "T8 exempt: NCAAM market odds widget, not NFL/CFB house forecast.",
    ownedBy: "t8",
    consultsReleaseGate: false,
    exemptionReason:
      "Android NCAAM market-odds widget. Not an NFL/CFB house forecast surface.",
  },
  {
    id: "dev-edge-board-mobile-qa",
    path: "/dev/edge-board-mobile-qa",
    kind: "page_rsc",
    gate: "auth/staff",
    sourceFile: "app/dev/edge-board-mobile-qa/page.tsx",
    requiredSourceToken: "getStaffAccessState",
    ownedBy: "t8",
    consultsReleaseGate: false,
  },
  {
    id: "wall-chart-nfl",
    path: "/wall-chart/nfl-2026",
    kind: "page_rsc",
    gate: "exempt_no_model_numbers",
    sourceFile: "app/wall-chart/nfl-2026/page.tsx",
    requiredSourceToken:
      "T8 exempt: official schedule grid (opponent labels only). No KEI/fair/edge.",
    ownedBy: "t8",
    consultsReleaseGate: false,
    exemptionReason:
      "Printable official schedule grid (opponent labels only). No KEI, fair, edge, or PLAY.",
  },
  {
    id: "api-pro-retention-report",
    path: "/api/pro/retention/report",
    kind: "retention",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/api/pro/retention/report/route.ts",
    requiredSourceToken: "generateWeeklyReport",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
  {
    id: "api-pro-retention-alerts-preview",
    path: "/api/pro/retention/alerts/preview",
    kind: "retention",
    gate: "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert",
    sourceFile: "app/api/pro/retention/alerts/preview/route.ts",
    requiredSourceToken: "evaluateAlertRules",
    ownedBy: "t8",
    consultsReleaseGate: true,
  },
] as const;

export type T8FlagScenario = {
  id: "default_flags" | "public_flag_true_uncertified";
  publicEnabled: boolean;
  certBound: boolean;
};

export const T8_FLAG_SCENARIOS: readonly T8FlagScenario[] = [
  { id: "default_flags", publicEnabled: false, certBound: false },
  {
    id: "public_flag_true_uncertified",
    publicEnabled: true,
    certBound: false,
  },
];

export type T8PaintResult = {
  surfaceId: string;
  scenario: T8FlagScenario["id"];
  allowed: boolean;
  reason:
    | NflSubscriberForecastReleaseReason
    | "editorial_no_forecast"
    | "ungated_nfl_desk";
  cert: 0 | 1;
  body: unknown;
  verdict: T8Verdict;
  ownedBy: T8Owner;
  consultsReleaseGate: boolean;
};

const T8_EDITORIAL_GATES: ReadonlySet<T8GateName> = new Set([
  "none_editorial",
  "noop_mailer",
  "WAITLIST_CAPTURE_ENABLED",
  "auth/staff",
  "auth/pro",
  "C10_PUBLIC_ALLOWLIST",
  "Coming Soon",
  "exempt_no_model_numbers",
]);

export function t8SurfaceOwner(surface: T8Surface): T8Owner {
  return surface.ownedBy ?? "t8";
}

export function t8MatrixCounts(): {
  total: number;
  pass: number;
  finding: number;
} {
  let pass = 0;
  let finding = 0;
  for (const surface of T8_SURFACES) {
    if (t8ExpectedVerdict(surface) === "PASS") pass += 1;
    else finding += 1;
  }
  return { total: T8_SURFACES.length, pass, finding };
}

/**
 * Surfaces with no Next.js handler/page in this package (Kotlin, Python).
 * Do not present this list as a pass count. INVOKED is the in-package
 * handler/page/lib target list. EXECUTED is the runtime subset that
 * returned a scannable body (not not-found / redirect).
 */
export const T8_DECLARED_ONLY_SURFACE_IDS = [
  "android-odds-widget",
  "c10-model-service",
  "rss-injury",
] as const;

export function t8ExecutedTargetIds(): string[] {
  const declared = new Set<string>(T8_DECLARED_ONLY_SURFACE_IDS);
  return T8_SURFACES.map((surface) => surface.id).filter(
    (id) => !declared.has(id),
  );
}

export function t8EvidenceCounts(): {
  declared: number;
  invoked: number;
  declaredOnly: number;
} {
  const declared = T8_SURFACES.length;
  const declaredOnly = T8_DECLARED_ONLY_SURFACE_IDS.length;
  return {
    declared,
    invoked: declared - declaredOnly,
    declaredOnly,
  };
}

export function t8IsEditorialSurface(surface: T8Surface): boolean {
  return T8_EDITORIAL_GATES.has(surface.gate);
}

export function t8SurfaceConsultsReleaseGate(surface: T8Surface): boolean {
  if (surface.consultsReleaseGate != null) return surface.consultsReleaseGate;
  return (
    surface.gate === "NFL_EDGE_BOARD_PUBLIC_ENABLED+cert" ||
    surface.gate === "NFL_FAIR_LINES_CERT+market" ||
    surface.gate === "CFB_EDGE_BOARD_PUBLIC_ENABLED"
  );
}

/**
 * PASS = gate or editorial path suppresses the injected forecast.
 * FINDING = file does not consult the T8 release gate; leak recorded, not
 * patched here when owned by draft PR #743.
 */
export function t8ExpectedVerdict(surface: T8Surface): T8Verdict {
  if (t8IsEditorialSurface(surface)) return "PASS";
  if (
    surface.gate === "ungated_nfl_desk" ||
    !t8SurfaceConsultsReleaseGate(surface)
  ) {
    return "FINDING";
  }
  return "PASS";
}

function releaseInputForScenario(
  scenario: T8FlagScenario,
): NflSubscriberForecastReleaseInput {
  if (!scenario.certBound) {
    return {
      publicEnabled: scenario.publicEnabled,
      internalOverride: false,
      expected: {
        runId: null,
        sha256: null,
        certifiedAt: null,
        maxAgeHours: 168,
      },
      observed: {
        runId: T8_SYNTHETIC_MODEL_VERSION,
        sha256: null,
      },
    };
  }
  return {
    publicEnabled: scenario.publicEnabled,
    internalOverride: false,
  };
}

export function stripNflForecastLeakFields<T>(value: T): T {
  if (value == null || typeof value !== "object") return value;
  if (Array.isArray(value)) {
    return value.map((item) => stripNflForecastLeakFields(item)) as T;
  }
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if ((NFL_FORECAST_LEAK_FIELD_KEYS as readonly string[]).includes(key)) {
      continue;
    }
    out[key] = stripNflForecastLeakFields(child);
  }
  return out as T;
}

export function scrubUncertifiedNflForecastText(
  text: string,
  forecast: SyntheticUncertifiedNflForecast = syntheticUncertifiedNflForecast(),
): string {
  if (evaluateNflSubscriberForecastRelease().allowed) return text;
  let out = text;
  for (const sentinel of t8LeakSentinels(forecast)) {
    if (!sentinel) continue;
    out = out.split(sentinel).join("[suppressed]");
  }
  return out;
}

export function leakedSentinelsIn(
  body: unknown,
  forecast: SyntheticUncertifiedNflForecast = syntheticUncertifiedNflForecast(),
): string[] {
  const haystack = typeof body === "string" ? body : JSON.stringify(body);
  return t8LeakSentinels(forecast).filter((token) => haystack.includes(token));
}

/**
 * Inject the synthetic uncertified forecast at the data layer, then apply
 * the subscriber release gate **when the surface actually consults it**.
 * Ungated desks (#743-owned) return FINDING with the injected payload
 * so the matrix records the leak without T8 patching those files.
 */
export function paintNflSubscriberSurface(
  surface: T8Surface,
  forecast: SyntheticUncertifiedNflForecast,
  scenario: T8FlagScenario,
): T8PaintResult {
  const ownedBy = t8SurfaceOwner(surface);
  const consultsReleaseGate = t8SurfaceConsultsReleaseGate(surface);
  const verdict = t8ExpectedVerdict(surface);

  if (t8IsEditorialSurface(surface)) {
    return {
      surfaceId: surface.id,
      scenario: scenario.id,
      allowed: false,
      reason: "editorial_no_forecast",
      cert: 0,
      verdict: "PASS",
      ownedBy,
      consultsReleaseGate,
      body: {
        suppressed: true,
        reason: "editorial_no_forecast",
        cert: 0,
        injected: false,
      },
    };
  }

  if (verdict === "FINDING") {
    return {
      surfaceId: surface.id,
      scenario: scenario.id,
      allowed: true,
      reason: "ungated_nfl_desk",
      cert: 0,
      verdict: "FINDING",
      ownedBy,
      consultsReleaseGate: false,
      body: forecast,
    };
  }

  const cfb = surface.gate === "CFB_EDGE_BOARD_PUBLIC_ENABLED";
  const decision = cfb
    ? evaluateCfbSubscriberForecastRelease(releaseInputForScenario(scenario))
    : evaluateNflSubscriberForecastRelease(releaseInputForScenario(scenario));

  if (!decision.allowed) {
    const deny = cfb
      ? footballPublicNumbersAssembleUnavailablePayload("cfb")
      : nflUncertifiedForecastDenyPayload();
    return {
      surfaceId: surface.id,
      scenario: scenario.id,
      allowed: false,
      reason: decision.reason,
      cert: 0,
      verdict: "PASS",
      ownedBy,
      consultsReleaseGate,
      body: {
        ...deny,
        reason: decision.reason,
        cert: 0,
        surfaceId: surface.id,
        playEnabled: NFL_FAIR_LINES_PLAY_ENABLED,
        kellyEnabled: NFL_FAIR_LINES_KELLY_ENABLED,
      },
    };
  }

  return {
    surfaceId: surface.id,
    scenario: scenario.id,
    allowed: true,
    reason: decision.reason,
    cert: decision.cert,
    verdict: "FINDING",
    ownedBy,
    consultsReleaseGate,
    body: forecast,
  };
}

export function t8DefaultPublicFlag(): boolean {
  return NFL_EDGE_BOARD_PUBLIC_ENABLED;
}

export function t8UncertifiedCode(): string {
  return NFL_UNCERTIFIED_FORECAST_CODE;
}
