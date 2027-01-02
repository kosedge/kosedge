/**
 * Single source of truth for Free vs Pro product value.
 *
 * Each comparison row maps to a real App Router page and the gate that
 * actually protects it. Features that are not live are `coming_soon`.
 * Do not imply they are live.
 *
 * Prices live in `lib/config/pricing.ts` (PR #721). This file must not
 * change those amounts.
 */

export const SAMPLE_DATA_LABEL = "Sample data";

export const SAMPLE_DATA_DISCLAIMER =
  "Sample data — not a live slate, not real picks, not performance.";

export const UPGRADE_LEARN_HREF = "/pricing#subscription-compare";
export const UPGRADE_SIGNUP_HREF = "/auth/signup?callbackUrl=/pricing";
export const FREE_DESK_HREF = "/edge-board/ncaam";

export const UPGRADE_LEARN_LABEL = "See what’s free vs Pro";
export const UPGRADE_PAYWALL_LABEL = "Pro — coming soon";
export const FREE_DESK_LABEL = "Browse the free desk";

/**
 * How a comparison row is gated. Tokens must match lib/auth:
 *
 * - public: page is outside `app/(pro)`; no getProAccessState wall
 * - public-pro-path: under the Pro tree but `isPublicProPath` skips the wall
 * - pro-layout: `getProAccessState()` in `app/(pro)/pro/layout.tsx`
 * - insights-entitled: `getEntitledProAccessState()` in `lib/auth/pro.ts`
 *   (ignores OPEN_ACCESS_PREVIEW; anonymous / free / Pro)
 */
export type FeatureGate =
  | "public"
  | "public-pro-path"
  | "pro-layout"
  | "insights-entitled";

export type PlanCell = "included" | "not_included" | "teaser" | "coming_soon";

export type FeatureAvailability = "live" | "coming_soon";

export type ComingSoonFlagExport =
  | "CFB_EDGE_BOARD_PUBLIC_ENABLED"
  | "NFL_EDGE_BOARD_PUBLIC_ENABLED";

export type SubscriptionFeature = {
  id: string;
  name: string;
  description: string;
  /** Canonical route or App Router pattern (`/insights/notes/[slug]`). */
  route: string;
  /** Concrete href used in the table. Never a `[param]` pattern. */
  href: string;
  /** Page module relative to apps/web. */
  pageFile: string;
  gate: FeatureGate;
  free: PlanCell;
  pro: PlanCell;
  availability: FeatureAvailability;
  featured?: boolean;
  /** When set, the named public kill switch in this file must stay false. */
  comingSoonFlag?: ComingSoonFlagExport;
  comingSoonFlagFile?: "lib/cfb-edge-board-public.ts";
};

export const FEATURE_GATE_AUTH = {
  public: {
    usesProLayout: false,
    publicProPath: false,
    pageMustImport: null,
  },
  "public-pro-path": {
    usesProLayout: true,
    publicProPath: true,
    pageMustImport: null,
  },
  "pro-layout": {
    usesProLayout: true,
    publicProPath: false,
    pageMustImport: null,
    layoutMustImport: "getProAccessState",
  },
  "insights-entitled": {
    usesProLayout: false,
    publicProPath: false,
    pageMustImport: "getEntitledProAccessState",
  },
} as const;

export const SUBSCRIPTION_FEATURES: readonly SubscriptionFeature[] = [
  {
    id: "public-edge-board",
    name: "Public Edge Board (CBB)",
    description:
      "Public CBB Edge Board shell. Numbers appear only with a live as-of — empty and carried-without-quotes are not live.",
    route: "/edge-board/ncaam",
    href: "/edge-board/ncaam",
    pageFile: "app/edge-board/[sport]/page.tsx",
    gate: "public",
    free: "included",
    pro: "included",
    availability: "live",
    featured: true,
  },
  {
    id: "odds-compare",
    name: "Odds comparison",
    description:
      "Multi-book line shopping shell. Empty rows and carried-without-quotes are not live odds.",
    route: "/odds/ncaam",
    href: "/odds/ncaam",
    pageFile: "app/odds/[sport]/page.tsx",
    gate: "public",
    free: "included",
    pro: "included",
    availability: "live",
    featured: true,
  },
  {
    id: "insights-doctrine",
    name: "Insights Doctrine",
    description: "House rules and process. Always free.",
    route: "/insights/doctrine",
    href: "/insights/doctrine",
    pageFile: "app/(docs)/insights/doctrine/page.tsx",
    gate: "public",
    free: "included",
    pro: "included",
    availability: "live",
    featured: true,
  },
  {
    id: "insights-teasers",
    name: "Insights weekly teasers",
    description: "Public This Week shelf. Pro notes show as teasers only.",
    route: "/insights",
    href: "/insights",
    pageFile: "app/(docs)/insights/page.tsx",
    gate: "public",
    free: "teaser",
    pro: "included",
    availability: "live",
    featured: true,
  },
  {
    id: "insights-desk-notes",
    name: "Full Insights desk notes",
    description:
      "Insights summaries only. Full Pro desk notes are not available yet.",
    route: "/insights/notes/[slug]",
    href: "/insights",
    pageFile: "app/(docs)/insights/notes/[slug]/page.tsx",
    gate: "insights-entitled",
    free: "not_included",
    pro: "teaser",
    availability: "live",
    featured: true,
  },
  {
    id: "methodology",
    name: "Methodology",
    description: "How the desk measures itself. Public.",
    route: "/methodology",
    href: "/methodology",
    pageFile: "app/methodology/page.tsx",
    gate: "public",
    free: "included",
    pro: "included",
    availability: "live",
  },
  {
    id: "model-transparency",
    name: "Model transparency",
    description: "Open Pro-tree doc. Layout skips the entitlement wall.",
    route: "/pro/model-transparency",
    href: "/pro/model-transparency",
    pageFile: "app/(pro)/pro/model-transparency/page.tsx",
    gate: "public-pro-path",
    free: "included",
    pro: "included",
    availability: "live",
  },
  {
    id: "cfb-pro-slate",
    name: "CFB Pro slate",
    description:
      "Route exists and is Pro-gated. Product is Coming soon until a CFB cert exists.",
    route: "/pro/cfb/slate",
    href: "/pro/cfb/slate",
    pageFile: "app/(pro)/pro/cfb/slate/page.tsx",
    gate: "pro-layout",
    free: "not_included",
    pro: "coming_soon",
    availability: "coming_soon",
    featured: true,
  },
  {
    id: "cfb-project-game",
    name: "CFB project-game",
    description:
      "Route exists and is Pro-gated. Product is Coming soon until a CFB cert exists.",
    route: "/pro/cfb/project-game",
    href: "/pro/cfb/project-game",
    pageFile: "app/(pro)/pro/cfb/project-game/page.tsx",
    gate: "pro-layout",
    free: "not_included",
    pro: "coming_soon",
    availability: "coming_soon",
  },
  {
    id: "cfb-projections",
    name: "CFB projections",
    description:
      "Route exists and is Pro-gated. Product is Coming soon until a CFB cert exists.",
    route: "/pro/cfb/projections",
    href: "/pro/cfb/projections",
    pageFile: "app/(pro)/pro/cfb/projections/page.tsx",
    gate: "pro-layout",
    free: "not_included",
    pro: "coming_soon",
    availability: "coming_soon",
  },
  {
    id: "kei-lines",
    name: "KEI lines",
    description:
      "KEI lines are not available while model data is unavailable. Football KEI coming soon.",
    route: "/pro/kei-lines",
    href: "/pro/kei-lines",
    pageFile: "app/(pro)/pro/kei-lines/page.tsx",
    gate: "pro-layout",
    free: "not_included",
    pro: "coming_soon",
    availability: "live",
    featured: true,
  },
  {
    id: "power-ratings",
    name: "Power ratings",
    description: "Entitled power-ratings hub.",
    route: "/pro/power-ratings",
    href: "/pro/power-ratings",
    pageFile: "app/(pro)/pro/power-ratings/page.tsx",
    gate: "pro-layout",
    free: "not_included",
    pro: "included",
    availability: "live",
  },
  {
    id: "nba-pro-hub",
    name: "NBA Pro hub",
    description:
      "Entitled NBA overview: Insights, educational calculator, methodology. Boards stay honest-empty without a live as-of.",
    route: "/pro/nba/overview",
    href: "/pro/nba/overview",
    pageFile: "app/(pro)/pro/nba/overview/page.tsx",
    gate: "pro-layout",
    free: "not_included",
    pro: "included",
    availability: "live",
  },
  {
    id: "ncaam-pro-hub",
    name: "CBB Pro hub",
    description:
      "Entitled CBB overview: Insights, educational calculator, methodology. Boards stay honest-empty without a live as-of.",
    route: "/pro/ncaam/overview",
    href: "/pro/ncaam/overview",
    pageFile: "app/(pro)/pro/ncaam/overview/page.tsx",
    gate: "pro-layout",
    free: "not_included",
    pro: "included",
    availability: "live",
  },
  {
    id: "market-calculator",
    name: "Educational odds calculator",
    description:
      "Spread, total, and moneyline implied probability, vig removal, and two-book compare from prices you enter. Educational — not live quotes.",
    route: "/pro/tools/market-calculator",
    href: "/pro/tools/market-calculator",
    pageFile: "app/(pro)/pro/tools/market-calculator/page.tsx",
    gate: "pro-layout",
    free: "not_included",
    pro: "included",
    availability: "live",
    featured: true,
  },
  {
    id: "cfb-public-edge-board",
    name: "CFB public Edge Board",
    description:
      "Public CFB numbers stay Coming soon while CFB_EDGE_BOARD_PUBLIC_ENABLED is false.",
    route: "/edge-board/cfb",
    href: "/edge-board/cfb",
    pageFile: "app/edge-board/[sport]/page.tsx",
    gate: "public",
    free: "coming_soon",
    pro: "coming_soon",
    availability: "coming_soon",
    comingSoonFlag: "CFB_EDGE_BOARD_PUBLIC_ENABLED",
    comingSoonFlagFile: "lib/cfb-edge-board-public.ts",
    featured: true,
  },
  {
    id: "nfl-public-edge-board",
    name: "NFL public Edge Board",
    description:
      "Public NFL numbers stay Coming soon while NFL_EDGE_BOARD_PUBLIC_ENABLED is false. NFL is NO-GO.",
    route: "/edge-board/nfl",
    href: "/edge-board/nfl",
    pageFile: "app/edge-board/[sport]/page.tsx",
    gate: "public",
    free: "coming_soon",
    pro: "coming_soon",
    availability: "coming_soon",
    comingSoonFlag: "NFL_EDGE_BOARD_PUBLIC_ENABLED",
    comingSoonFlagFile: "lib/cfb-edge-board-public.ts",
  },
  {
    id: "nfl-pro-hub",
    name: "NFL Pro desk",
    description:
      "Route exists and is Pro-gated. Product is Coming soon (NFL NO-GO).",
    route: "/pro/nfl/overview",
    href: "/pro/nfl/overview",
    pageFile: "app/(pro)/pro/nfl/overview/page.tsx",
    gate: "pro-layout",
    free: "not_included",
    pro: "coming_soon",
    availability: "coming_soon",
  },
  {
    id: "nfl-fantasy-draft",
    name: "NFL fantasy draft",
    description:
      "Route exists and is Pro-gated. Product is Coming soon (NFL NO-GO).",
    route: "/pro/nfl/fantasy/draft",
    href: "/pro/nfl/fantasy/draft",
    pageFile: "app/(pro)/pro/nfl/fantasy/draft/page.tsx",
    gate: "pro-layout",
    free: "not_included",
    pro: "coming_soon",
    availability: "coming_soon",
  },
  {
    id: "nfl-survivor",
    name: "NFL survivor",
    description:
      "Route exists and is Pro-gated. Product is Coming soon (NFL NO-GO).",
    route: "/pro/nfl/survivor",
    href: "/pro/nfl/survivor",
    pageFile: "app/(pro)/pro/nfl/survivor/page.tsx",
    gate: "pro-layout",
    free: "not_included",
    pro: "coming_soon",
    availability: "coming_soon",
  },
];

export type SamplePreviewRow = {
  id: string;
  matchup: string;
  market: string;
  sampleLine: string;
  sampleModel: string;
  sampleEdge: string;
};

/** Fictional matchups only. Never real clubs, picks, or results. */
export const SAMPLE_PREVIEW_ROWS: readonly SamplePreviewRow[] = [
  {
    id: "sample-state-demo-tech",
    matchup: "Sample State @ Demo Tech",
    market: "Spread",
    sampleLine: "Demo Tech -3.5",
    sampleModel: "-2.0",
    sampleEdge: "1.5",
  },
  {
    id: "north-college-west-u",
    matchup: "North College vs West U",
    market: "Total",
    sampleLine: "48.5",
    sampleModel: "47.0",
    sampleEdge: "1.5",
  },
  {
    id: "east-academy-metro",
    matchup: "East Academy @ Metro College",
    market: "Spread",
    sampleLine: "East Academy +7.0",
    sampleModel: "+5.5",
    sampleEdge: "1.5",
  },
];

export function planCellLabel(cell: PlanCell): string {
  switch (cell) {
    case "included":
      return "Included";
    case "not_included":
      return "Not included";
    case "teaser":
      return "Teaser";
    case "coming_soon":
      return "Coming soon";
  }
}

export function featureHref(feature: SubscriptionFeature): string {
  return feature.href;
}

export function featuredSubscriptionFeatures(): SubscriptionFeature[] {
  return SUBSCRIPTION_FEATURES.filter((row) => row.featured);
}

export function pageFileToRoutePattern(pageFile: string): string {
  const trimmed = pageFile.replace(/^app\//, "").replace(/\/page\.tsx$/, "");
  const withoutGroups = trimmed.replace(/\([^/]+\)\//g, "");
  return `/${withoutGroups}`;
}

export function routeMatchesPageFile(route: string, pageFile: string): boolean {
  const pattern = pageFileToRoutePattern(pageFile);
  const patternSegs = pattern.split("/").filter(Boolean);
  const routeSegs = route.split("/").filter(Boolean);
  if (patternSegs.length !== routeSegs.length) return false;
  return patternSegs.every((seg, i) => {
    if (seg.startsWith("[") && seg.endsWith("]")) return true;
    return seg === routeSegs[i];
  });
}
