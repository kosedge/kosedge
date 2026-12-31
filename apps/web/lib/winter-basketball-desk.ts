/**
 * January CBB / NBA Pro desk — links existing cleared Insights and
 * methodology. Does not publish new articles or turn boards on.
 */

export const WINTER_BASKETBALL_SPORTS = ["nba", "ncaam"] as const;
export type WinterBasketballSport = (typeof WINTER_BASKETBALL_SPORTS)[number];

export type WinterDeskLink = {
  href: string;
  label: string;
  hint: string;
};

export type WinterBasketballDesk = {
  sportKey: WinterBasketballSport;
  sportLabel: string;
  overviewHref: string;
  calculatorHref: string;
  insights: WinterDeskLink[];
  methodology: WinterDeskLink[];
  boards: WinterDeskLink[];
};

const SHARED_METHODOLOGY: WinterDeskLink[] = [
  {
    href: "/methodology",
    label: "Methodology",
    hint: "How KEI, confidence, and data sources work.",
  },
  {
    href: "/limitations",
    label: "Limitations",
    hint: "What the desk will not claim, including pending performance reporting.",
  },
  {
    href: "/pro/model-transparency",
    label: "Model transparency",
    hint: "Product map. Open without a Pro wall.",
  },
];

export const WINTER_BASKETBALL_DESKS: Record<
  WinterBasketballSport,
  WinterBasketballDesk
> = {
  nba: {
    sportKey: "nba",
    sportLabel: "NBA",
    overviewHref: "/pro/nba/overview",
    calculatorHref: "/pro/nba/calculator",
    insights: [
      {
        href: "/insights/notes/nba-process-note-thin-slate",
        label: "NBA: Thin Slate, Full Process",
        hint: "Pro notes are not yet published; Pro members will see them once released.",
      },
      {
        href: "/insights/sports/nba",
        label: "NBA Insights",
        hint: "This Week shelf tagged NBA.",
      },
      {
        href: "/insights/doctrine",
        label: "Doctrine",
        hint: "House process essays. Always free.",
      },
    ],
    methodology: SHARED_METHODOLOGY,
    boards: [
      {
        href: "/odds/nba",
        label: "Compare Odds",
        hint: "Public shell. Empty and carried-without-quotes are not live.",
      },
      {
        href: "/edge-board/nba",
        label: "NBA Edge Board",
        hint: "Public shell. Assemble stays gated. We do not invent rows.",
      },
      {
        href: "/pro/nba/fair-lines",
        label: "NBA Fair Lines",
        hint: "Pro desk. Honest unavailable when the model join is down.",
      },
    ],
  },
  ncaam: {
    sportKey: "ncaam",
    sportLabel: "College Basketball",
    overviewHref: "/pro/ncaam/overview",
    calculatorHref: "/pro/ncaam/calculator",
    insights: [
      {
        href: "/insights/notes/cbb-market-vs-power",
        label: "CBB: Power vs Market Early Tells",
        hint: "Pro notes are not yet published; Pro members will see them once released.",
      },
      {
        href: "/insights/sports/ncaam",
        label: "CBB Insights",
        hint: "This Week shelf tagged college basketball.",
      },
      {
        href: "/insights/doctrine",
        label: "Doctrine",
        hint: "House process essays. Always free.",
      },
    ],
    methodology: SHARED_METHODOLOGY,
    boards: [
      {
        href: "/odds/ncaam",
        label: "Compare Odds",
        hint: "Public shell. Empty and carried-without-quotes are not live.",
      },
      {
        href: "/edge-board/ncaam",
        label: "CBB Edge Board",
        hint: "Public shell. Assemble stays gated. We do not invent rows.",
      },
      {
        href: "/pro/ncaam/fair-lines",
        label: "CBB Fair Lines",
        hint: "Pro desk. Honest empty when no live as-of exists.",
      },
    ],
  },
};

export const WINTER_DESK_PRINCIPLE =
  "The number is the product, not the pick. We will not sell access to a number we cannot defend.";

export function getWinterBasketballDesk(
  sportKey: string,
): WinterBasketballDesk | null {
  if (sportKey === "nba" || sportKey === "ncaam") {
    return WINTER_BASKETBALL_DESKS[sportKey];
  }
  return null;
}

export function isWinterBasketballSport(
  sportKey: string,
): sportKey is WinterBasketballSport {
  return sportKey === "nba" || sportKey === "ncaam";
}
