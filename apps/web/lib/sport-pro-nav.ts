/**
 * Shared multi-sport Pro navigation — research desk IA.
 * Tagline: Built on Data. Driven by Edge.
 *
 * NFL keeps its expanded tool set (Wall Chart, Fantasy, DFS, Awards, etc.).
 * Other sports get the shared foundation plus sport-specific desks only.
 */

import type { SportKey } from "@/lib/sports";
import { getSport, supportsPropsFantasy } from "@/lib/sports";
import { sportIsMarketsOnlyEdgeBoard } from "@/lib/edge-board-kei-availability";
import { withoutCfbEdgeBoardHrefs } from "@/lib/cfb-edge-board-public";

export type SportNavItem = {
  href: string;
  label: string;
  primary?: boolean;
  /** Green glow emphasis — Edge Board primary CTA in subnav. */
  emphasis?: "green";
};

export const SPORT_TAGLINE = "Built on Data. Driven by Edge.";
export const SPORT_DESK_SUBTITLE = "Pro research desk";

type SportNavConfig = {
  primary: SportNavItem[];
  tools: SportNavItem[];
  slateLabel: string;
};

function edgesDeskHref(sport: SportKey): string {
  return sport === "mlb" ? "/pro/mlb/edges" : `/pro/${sport}/edges`;
}

function sharedTools(sport: SportKey): SportNavItem[] {
  const keiHref = getKeiLinesBoardHref(sport);
  const keiTool: SportNavItem = sportIsMarketsOnlyEdgeBoard(sport)
    ? {
        href: keiHref,
        label: "KEI (not shipped)",
      }
    : {
        href: keiHref,
        label: "KEI Projections",
      };
  return [
    { href: `/odds/${sport}`, label: "Compare Odds" },
    // Desk surface — demoted from primary so Edge Board is the sole decision CTA.
    { href: edgesDeskHref(sport), label: "Edges desk" },
    { href: `/pro/${sport}/execution`, label: "Execution Monitor" },
    keiTool,
    { href: `/pro/${sport}/tracking`, label: "Sport Tracking" },
    { href: "/pro/model-transparency", label: "Model Transparency" },
    { href: "/pro/clv-tracker", label: "CLV Tracker" },
  ];
}

function corePrimary(
  sport: SportKey,
  opts: {
    slateLabel: string;
    /** Extra desk item after Fair/KEI Lines (Tempo, Run Line, Goalie, Props, etc.) */
    deskExtras?: SportNavItem[];
  },
): SportNavItem[] {
  return [
    { href: `/pro/${sport}/overview`, label: "Overview", primary: true },
    {
      href: `/edge-board/${sport}`,
      label: "Edge Board",
      primary: true,
      emphasis: "green",
    },
    {
      href: `/pro/${sport}/slate/today`,
      label: opts.slateLabel,
      primary: true,
    },
    {
      href: `/pro/${sport}/fair-lines`,
      label: sportIsMarketsOnlyEdgeBoard(sport) ? "Fair Lines" : "KEI Lines",
    },
    ...(opts.deskExtras ?? []),
    { href: `/pro/power-ratings/${sport}`, label: "Power Ratings" },
    { href: `/pro/${sport}/teams`, label: "Teams" },
  ];
}

const SPORT_NAV: Record<SportKey, SportNavConfig> = {
  nfl: {
    slateLabel: "Weekly Slate",
    primary: [
      { href: "/pro/nfl/overview", label: "Overview", primary: true },
      {
        href: "/edge-board/nfl",
        label: "Edge Board",
        primary: true,
        emphasis: "green",
      },
      { href: "/pro/nfl/slate/today", label: "Weekly Slate", primary: true },
      { href: "/pro/nfl/survivor", label: "Survivor", primary: true },
      // In-season Fantasy landing is this week's DFS slate.
      { href: "/pro/nfl/dfs", label: "Fantasy", primary: true },
      { href: "/pro/power-ratings/nfl", label: "Power Ratings" },
      { href: "/pro/nfl/club", label: "Club Desk", primary: true },
      { href: "/pro/nfl/teams", label: "Teams" },
    ],
    tools: [
      // Demoted from primary — live in Overview body / More tools.
      { href: "/pro/nfl/fair-lines", label: "KEI Lines" },
      { href: "/pro/nfl/line-curve", label: "Line Curve" },
      // Desk surface — not a dual primary with Edge Board (product center).
      { href: "/pro/nfl/edges", label: "Edges desk" },
      { href: "/pro/nfl/model", label: "Season Model" },
      { href: "/pro/nfl/game-boxes", label: "Game Boxes" },
      { href: "/pro/nfl/previews", label: "Team Previews" },
      { href: "/odds/nfl", label: "Compare Odds" },
      { href: "/record/nfl", label: "Desk record" },
      { href: "/pro/prediction-market", label: "Prediction Markets" },
      { href: "/pro/nfl/execution", label: "Execution Monitor" },
      { href: "/pro/nfl/projections", label: "Futures" },
      { href: "/pro/nfl/standings", label: "Standings" },
      { href: "/pro/nfl/depth-charts", label: "Depth Charts" },
      { href: "/pro/nfl/injuries", label: "Injuries & News" },
      // Fantasy primary nav is in-season DFS; weekly stays in tools.
      { href: "/pro/nfl/weekly-fantasy", label: "Weekly Fantasy" },
      { href: "/pro/nfl/dfs", label: "DFS Board" },
      { href: "/wall-chart/nfl-2026", label: "Wall Chart" },
      { href: "/pro/model-transparency", label: "Model Transparency" },
    ],
  },
  ncaam: {
    slateLabel: "Daily Slate",
    primary: corePrimary("ncaam", {
      slateLabel: "Daily Slate",
      deskExtras: [{ href: "/pro/ncaam/tempo", label: "Tempo" }],
    }),
    tools: [
      ...sharedTools("ncaam"),
      { href: "/pro/ncaam/calculator", label: "Odds calculator" },
      { href: "/pro/ncaam/standings", label: "Standings" },
      { href: "/pro/ncaam/stats", label: "Efficiency" },
    ],
  },
  cfb: {
    slateLabel: "Weekly Slate",
    primary: [
      { href: "/pro/cfb/overview", label: "Overview", primary: true },
      {
        href: "/edge-board/cfb",
        label: "Edge Board",
        primary: true,
        emphasis: "green",
      },
      { href: "/pro/cfb/slate?week=1", label: "Slate", primary: true },
      { href: "/pro/cfb/model", label: "Model", primary: true },
      { href: "/pro/cfb/project-game", label: "Project Game", primary: true },
      { href: "/pro/cfb/projections", label: "Projections", primary: true },
      { href: "/pro/cfb/futures", label: "Futures", primary: true },
      { href: "/pro/cfb/teams", label: "Teams", primary: true },
      { href: "/pro/cfb/previews", label: "Previews", primary: true },
    ],
    tools: [
      { href: "/odds/cfb", label: "Compare Odds" },
      { href: "/record/cfb", label: "Desk record" },
      { href: "/pro/cfb/conferences", label: "Conferences" },
      { href: "/pro/cfb/teams", label: "Power Ratings" },
      { href: "/pro/cfb/fair-lines", label: "KEI Lines" },
      { href: "/pro/cfb/line-curve", label: "Line Curve" },
      { href: "/pro/model-transparency", label: "Model Transparency" },
    ],
  },
  nba: {
    slateLabel: "Daily Slate",
    primary: corePrimary("nba", {
      slateLabel: "Daily Slate",
      deskExtras: [{ href: "/pro/nba/props", label: "Props" }],
    }),
    tools: [
      ...sharedTools("nba"),
      { href: "/pro/nba/calculator", label: "Odds calculator" },
      { href: "/pro/nba/fantasy", label: "Fantasy" },
      { href: "/pro/nba/injuries", label: "Injuries & News" },
      { href: "/pro/nba/standings", label: "Standings" },
      { href: "/pro/nba/stats", label: "Pace / Efficiency" },
    ],
  },
  mlb: {
    slateLabel: "Daily Slate",
    primary: corePrimary("mlb", {
      slateLabel: "Daily Slate",
      deskExtras: [
        { href: "/pro/mlb/fair-lines?focus=run-line", label: "Run Line" },
        { href: "/pro/mlb/props", label: "Props" },
      ],
    }),
    tools: [
      ...sharedTools("mlb"),
      { href: "/pro/mlb/injuries", label: "Injuries & News" },
      { href: "/pro/mlb/standings", label: "Standings" },
    ],
  },
  nhl: {
    slateLabel: "Daily Slate",
    primary: corePrimary("nhl", {
      slateLabel: "Daily Slate",
      deskExtras: [{ href: "/pro/nhl/goalies", label: "Goalie Desk" }],
    }),
    tools: [
      ...sharedTools("nhl"),
      { href: "/pro/nhl/fantasy", label: "Fantasy" },
      { href: "/pro/nhl/injuries", label: "Injuries & News" },
      { href: "/pro/nhl/standings", label: "Standings" },
      { href: "/pro/nhl/props", label: "Limited Props" },
    ],
  },
  wnba: {
    slateLabel: "Daily Slate",
    primary: corePrimary("wnba", {
      slateLabel: "Daily Slate",
      deskExtras: [{ href: "/pro/wnba/props", label: "Props" }],
    }),
    tools: [
      ...sharedTools("wnba"),
      { href: "/pro/wnba/fantasy", label: "Fantasy" },
      { href: "/pro/wnba/injuries", label: "Injuries & News" },
      { href: "/pro/wnba/standings", label: "Standings" },
      { href: "/pro/wnba/stats", label: "Pace / Usage" },
    ],
  },
};

export function getSportNavConfig(sportKey: string): SportNavConfig {
  const key = (sportKey || "nfl") as SportKey;
  return SPORT_NAV[key] ?? SPORT_NAV.nfl;
}

export function getSportPrimaryNav(sportKey: string): SportNavItem[] {
  return withoutCfbEdgeBoardHrefs(getSportNavConfig(sportKey).primary);
}

export function getSportToolNav(sportKey: string): SportNavItem[] {
  return withoutCfbEdgeBoardHrefs(getSportNavConfig(sportKey).tools);
}

export function getSportOverviewHref(sportKey: string): string {
  return `/pro/${sportKey || "nfl"}/overview`;
}

/**
 * Live KEI Lines board URL for a sport.
 * Prefer /pro/{sport}/fair-lines when that desk exists (six live sports).
 * Never send customers to /pro/{sport}/kei-lines (no page — 404) or the
 * NFL hub stub /pro/kei-lines/nfl (missing kei_lines_nfl.json).
 */
export function getKeiLinesBoardHref(sportKey: string): string {
  const key = (sportKey || "nfl").toLowerCase();
  if (
    key === "nfl" ||
    key === "cfb" ||
    key === "mlb" ||
    key === "nba" ||
    key === "nhl" ||
    key === "wnba" ||
    key === "ncaam"
  ) {
    return `/pro/${key}/fair-lines`;
  }
  return `/pro/kei-lines/${key}`;
}

export function getSportEdgeBoardHref(sportKey: string): string {
  const key = sportKey || "nfl";
  if (key === "cfb") return "/edge-board/cfb";
  return `/edge-board/${key}`;
}

export function sportHubHref(sportKey: string): string {
  return getSportOverviewHref(sportKey);
}

export function isSportNavActive(
  pathname: string | null | undefined,
  href: string,
  sportKey: string,
): boolean {
  if (!pathname) return false;

  const overview = `/pro/${sportKey}/overview`;
  if (href === overview) {
    return (
      pathname === `/pro/${sportKey}` ||
      pathname === overview ||
      pathname === `/pro/${sportKey}/hub`
    );
  }

  if (
    href === `/edge-board/${sportKey}` ||
    href.startsWith(`/edge-board/${sportKey}?`)
  ) {
    return (
      pathname === `/edge-board/${sportKey}` ||
      (sportKey === "nfl" && pathname === "/edge-board")
    );
  }

  if (href.startsWith(`/pro/${sportKey}/slate`)) {
    return pathname.startsWith(`/pro/${sportKey}/slate`);
  }

  if (sportKey === "nfl" && href === "/pro/nfl/club") {
    return (
      pathname.startsWith("/pro/nfl/club") ||
      pathname.startsWith("/pro/nfl/camp")
    );
  }

  if (sportKey === "nfl" && href === "/pro/nfl/dfs") {
    return (
      pathname === "/pro/nfl/dfs" ||
      pathname.startsWith("/pro/nfl/dfs/") ||
      pathname === "/pro/nfl/fantasy" ||
      pathname.startsWith("/pro/nfl/fantasy/")
    );
  }

  if (href.includes("?")) {
    const base = href.split("?")[0]!;
    return pathname === base || pathname.startsWith(`${base}/`);
  }

  if (href === `/pro/${sportKey}/props`) {
    return (
      pathname.startsWith(`/pro/${sportKey}/props`) ||
      pathname.startsWith(`/pro/${sportKey}/weekly-fantasy`)
    );
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}

export function sportDisplayShort(sportKey: string): string {
  return getSport(sportKey)?.label ?? sportKey.toUpperCase();
}

export function sportSupportsPropsNav(sportKey: string): boolean {
  return supportsPropsFantasy(sportKey);
}
