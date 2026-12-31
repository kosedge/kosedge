import { withoutCfbEdgeBoardHrefs } from "@/lib/cfb-edge-board-public";
import { supportsPropsFantasy, type SportKey } from "@/lib/sports";

export type DeskAccent = "gold" | "green" | "neutral";

export type BettingDeskCard = {
  href: string;
  title: string;
  description: string;
  cta: string;
  accent: DeskAccent;
  status: "active" | "placeholder";
};

export type HubFooterCard = {
  href: string;
  title: string;
  description: string;
  cta: string;
  accent: DeskAccent;
};

export type SportDeskConfig = {
  /** Short path label shown under Betting Desk, e.g. "KEI Lines → Edges" */
  pathLabel: string;
  /** Hero / market-section subtitle describing the desk workflow */
  pathSubtitle: string;
  cards: BettingDeskCard[];
  footerCards: HubFooterCard[];
};

const SHARED_FOOTER = (sportKey: string): HubFooterCard[] => [
  {
    href: `/pro/power-ratings/${sportKey}`,
    title: "Power Ratings",
    description:
      "Team strength, tiering, and historical movement with slate context.",
    cta: "View ratings →",
    accent: "gold",
  },
  sportKey === "cfb" || sportKey === "nhl"
    ? {
        // Fair-lines desk (not /pro/{sport}/kei-lines — that path 404s).
        href: `/pro/${sportKey}/fair-lines`,
        title: "KEI Lines",
        description:
          "No handicap model on this sport yet — honest empty, not invented KEI.",
        cta: "View KEI status →",
        accent: "neutral",
      }
    : {
        href: `/pro/${sportKey}/fair-lines`,
        title: "KEI Lines",
        description:
          "Projected spread/total baselines to benchmark current market prices.",
        cta: "View KEI lines →",
        accent: "neutral",
      },
];

function stubFairLines(sportKey: string, marketNoun: string): BettingDeskCard {
  return {
    href: `/pro/${sportKey}/fair-lines`,
    title: "Fair Lines",
    description: `Model ${marketNoun} reference board — fair prices without pick language. Board shell is live; model join pending.`,
    cta: "Open fair lines →",
    accent: "gold",
    // Navigable sport-specific shell (not a dead Pending tile).
    status: "active",
  };
}

function stubEdges(sportKey: string, edgeHint: string): BettingDeskCard {
  return {
    href: `/pro/${sportKey}/edges`,
    title: "Edges",
    description: edgeHint,
    cta: "Open edges desk →",
    accent: "green",
    status: "active",
  };
}

function stubThirdCard(
  sportKey: string,
  title: string,
  description: string,
  href?: string,
): BettingDeskCard {
  const propsHref = href ?? `/pro/${sportKey}/props`;
  return {
    href: propsHref,
    title,
    description,
    cta: `Open ${title.toLowerCase()} →`,
    accent: "neutral",
    status: "active",
  };
}

const DESK_BY_SPORT: Record<SportKey, SportDeskConfig> = {
  nfl: {
    pathLabel: "KEI Lines → Edges → Props",
    pathSubtitle:
      "Betting desk path: KEI Lines → Edges → Props, then Compare Odds / Futures / Awards.",
    cards: [
      {
        href: "/pro/nfl/fair-lines",
        title: "KEI Lines",
        description:
          "Kosedge spreads, totals, and fair moneylines for the slate.",
        cta: "Open KEI Lines →",
        accent: "gold",
        status: "active",
      },
      {
        href: "/pro/nfl/edges",
        title: "Edges",
        description: "Thresholded game + prop edges with side and confidence.",
        cta: "Open edges desk →",
        accent: "green",
        status: "active",
      },
      {
        href: "/pro/nfl/props",
        title: "Props",
        description: "Player and team prop research board for the slate.",
        cta: "Open props →",
        accent: "neutral",
        status: "active",
      },
    ],
    footerCards: [
      // Bottom 3×2 research grid — Power Ratings lives in Team Intel / primary nav.
      {
        href: "/pro/nfl/previews",
        title: "Team Previews",
        description:
          "All 32 KosEdge 2026 season previews with angles and win-total guides.",
        cta: "Read previews →",
        accent: "gold",
      },
      {
        href: "/pro/nfl/model",
        title: "Season Model",
        description:
          "Full-season engine hub — Game Boxes, Survivor, and projection lineage.",
        cta: "Open season model →",
        accent: "neutral",
      },
      {
        href: "/pro/nfl/game-boxes",
        title: "Game Boxes",
        description:
          "Projected skill-player boxes for a future matchup — model mean with typical range (low–high).",
        cta: "Open game boxes →",
        accent: "neutral",
      },
      {
        href: "/pro/model-transparency",
        title: "Model Transparency",
        description:
          "How Model, KEI, and each surface work — one hub, not a banner on every board.",
        cta: "Open model transparency →",
        accent: "green",
      },
      {
        href: "/wall-chart/nfl-2026",
        title: "Wall Chart",
        description:
          "Interactive + print-friendly 24×18 schedule tracker for the full season.",
        cta: "Open wall chart →",
        accent: "green",
      },
      {
        href: "/pro/nfl/fair-lines",
        title: "KEI Lines",
        description:
          "Kosedge spreads, totals, and fair moneylines for the slate.",
        cta: "Open KEI Lines →",
        accent: "gold",
      },
    ],
  },
  mlb: {
    pathLabel: "Fair Lines → Edges → Run Line",
    pathSubtitle:
      "MLB desk path: Fair Lines → Edges → Run Line, with starter/bullpen context into execution.",
    cards: [
      {
        href: "/pro/mlb/fair-lines",
        title: "Fair Lines",
        description:
          "Kosedge moneylines, totals, and run-line cover probs for today’s slate.",
        cta: "Open fair lines →",
        accent: "gold",
        status: "active",
      },
      {
        href: "/pro/mlb/edges",
        title: "Edges",
        description:
          "Today’s ML and total edges with quality score and stake fraction.",
        cta: "Open edges desk →",
        accent: "green",
        status: "active",
      },
      {
        href: "/pro/mlb/fair-lines?focus=run-line",
        title: "Run Line",
        description:
          "Home run-line fair spread and cover probability from the same projection set.",
        cta: "Open run line →",
        accent: "neutral",
        status: "active",
      },
    ],
    footerCards: [
      ...SHARED_FOOTER("mlb"),
      {
        href: "/odds/mlb",
        title: "Compare Odds",
        description:
          "Side-by-side moneylines and totals across books for the MLB slate.",
        cta: "Open odds compare →",
        accent: "gold",
      },
      {
        href: "/edge-board/mlb",
        title: "Public Edge Board",
        description:
          "Best Moneyline + Best O/U vs Our Moneyline / Our O/U; ML edge in prob points (LEAN ≥1.5pp / PLAY ≥3.0pp).",
        cta: "Open edge board →",
        accent: "green",
      },
    ],
  },
  nba: {
    pathLabel: "Insights → Calculator → Methodology",
    pathSubtitle:
      "NBA January desk: cleared Insights, educational calculator, methodology. Boards stay honest-empty until a live as-of exists.",
    cards: [
      {
        href: "/insights/notes/nba-process-note-thin-slate",
        title: "Insights",
        description:
          "Cleared NBA process note plus doctrine. Pro notes are not yet published; Pro members will see them once released.",
        cta: "Open Insights →",
        accent: "gold",
        status: "active",
      },
      {
        href: "/pro/nba/calculator",
        title: "Odds calculator",
        description:
          "Educational spread, total, and moneyline math from prices you enter. Not live quotes.",
        cta: "Open calculator →",
        accent: "green",
        status: "active",
      },
      {
        href: "/methodology",
        title: "Methodology",
        description:
          "How the desk measures itself. Public — no invented performance figures.",
        cta: "Read methodology →",
        accent: "neutral",
        status: "active",
      },
    ],
    footerCards: [
      ...SHARED_FOOTER("nba"),
      {
        href: "/pro/nba/fair-lines",
        title: "Fair Lines",
        description:
          "Research desk. Honest unavailable when the model join is down — not a live quote.",
        cta: "Open fair lines →",
        accent: "gold",
      },
      {
        href: "/odds/nba",
        title: "Compare Odds",
        description:
          "Public shell. Empty rows and carried-without-quotes are not live odds.",
        cta: "Open odds compare →",
        accent: "neutral",
      },
    ],
  },
  nhl: {
    pathLabel: "Edge Board → Fantasy → Props dark",
    pathSubtitle:
      "NHL desk path: Edge Board (Ch4 KEI) → Fantasy (Ch5/Ch7) → Props dark (Ch6). No props PLAY.",
    cards: [
      {
        href: "/edge-board/nhl",
        title: "Edge Board",
        description:
          "Open / Best / KEI for the posted slate. Tags stay PASS without trusted Best.",
        cta: "Open edge board →",
        accent: "gold",
        status: "active",
      },
      {
        href: "/pro/nhl/fantasy",
        title: "Fantasy",
        description:
          "Season and slate ranks from Ch5 PlayerProjection — same means, scored.",
        cta: "Open fantasy →",
        accent: "green",
        status: "active",
      },
      {
        href: "/pro/nhl/props",
        title: "Props (dark)",
        description:
          "Proj vs trusted Best only. Zero PLAY / LEAN until a later tag PR.",
        cta: "Open props →",
        accent: "neutral",
        status: "active",
      },
    ],
    footerCards: [
      ...SHARED_FOOTER("nhl"),
      {
        href: "/pro/nhl/goalies",
        title: "Goalie Desk",
        description:
          "Starter confirmation and total sensitivity for ML and totals research.",
        cta: "Open goalie desk →",
        accent: "gold",
      },
      {
        href: "/odds/nhl",
        title: "Compare Odds",
        description:
          "Side-by-side moneylines and totals across books for the NHL slate.",
        cta: "Open odds compare →",
        accent: "neutral",
      },
    ],
  },
  wnba: {
    pathLabel: "Edge Board → Fantasy → Props dark",
    pathSubtitle:
      "WNBA desk path: Edge Board (Ch4 KEI) → Fantasy (Ch5/Ch7) → Props dark (Ch6). No props PLAY.",
    cards: [
      {
        href: "/edge-board/wnba",
        title: "Edge Board",
        description:
          "Open / Best / KEI for the posted slate. Tags stay PASS without trusted Best.",
        cta: "Open edge board →",
        accent: "gold",
        status: "active",
      },
      {
        href: "/pro/wnba/fantasy",
        title: "Fantasy",
        description:
          "Season and slate ranks from Ch5 PlayerProjection — same means, scored.",
        cta: "Open fantasy →",
        accent: "green",
        status: "active",
      },
      {
        href: "/pro/wnba/props",
        title: "Props (dark)",
        description:
          "Proj vs trusted Best only. Zero PLAY / LEAN until a later tag PR.",
        cta: "Open props →",
        accent: "neutral",
        status: "active",
      },
    ],
    footerCards: [
      ...SHARED_FOOTER("wnba"),
      {
        href: "/pro/wnba/fair-lines",
        title: "Fair Lines",
        description: "Ch4 team KEI baselines for research — not a pick sheet.",
        cta: "Open fair lines →",
        accent: "gold",
      },
      {
        href: "/odds/wnba",
        title: "Compare Odds",
        description:
          "Side-by-side spreads and totals across books for the WNBA slate.",
        cta: "Open odds compare →",
        accent: "gold",
      },
      {
        href: "/edge-board/wnba",
        title: "Public Edge Board",
        description: "Open vs best prices with KEI and directional edge tags.",
        cta: "Open edge board →",
        accent: "green",
      },
    ],
  },
  cfb: {
    pathLabel: "Edge Board → Project Game → Projections → Futures → Teams",
    pathSubtitle:
      "CFB path: Edge Board (KEI vs market) → Project Game → Projections → Futures → Teams/Power.",
    cards: [
      {
        href: "/pro/cfb/slate?week=1",
        title: "Official Slate",
        description:
          "KosEdge W0–W2 slate (ESPN + Odds API fact-check). Open any FBS row in Project Game.",
        cta: "Open slate →",
        accent: "gold",
        status: "active",
      },
      {
        href: "/pro/cfb/project-game",
        title: "Project Game",
        description:
          "Model research-fair. KEI is the published line on the W0–W2 slate.",
        cta: "Open project game →",
        accent: "gold",
        status: "active",
      },
      {
        href: "/pro/cfb/projections",
        title: "Projections",
        description:
          "Frozen N=10,000 expected wins. E[wins] is not power. Futures separate.",
        cta: "Open projections →",
        accent: "neutral",
        status: "active",
      },
    ],
    footerCards: [
      {
        href: "/pro/cfb/teams",
        title: "Power + Teams",
        description:
          "136 FBS rows, conference filter, next opponent → Project Game.",
        cta: "Open power →",
        accent: "gold",
      },
      {
        href: "/pro/cfb/previews",
        title: "Team Previews",
        description:
          "KosEdge house-format previews — research language, no byline.",
        cta: "Read previews →",
        accent: "gold",
      },
      {
        href: "/pro/cfb/conferences",
        title: "Conference Previews",
        description: "Power 4 + Notre Dame note + AAC and Mountain West.",
        cta: "Open conferences →",
        accent: "neutral",
      },
      {
        href: "/edge-board/cfb",
        title: "Public Edge Board",
        description:
          "KEI vs trusted market. Outlier books cannot PLAY. Model stays research-fair.",
        cta: "Open edge board →",
        accent: "green",
      },
      {
        href: "/odds/cfb",
        title: "Compare Odds",
        description:
          "Side-by-side spreads and totals across books for the CFB slate.",
        cta: "Open odds compare →",
        accent: "gold",
      },
      {
        href: "/pro/model-transparency",
        title: "Model Transparency",
        description: "How Model, KEI, and each surface work — one hub.",
        cta: "Open model transparency →",
        accent: "green",
      },
      {
        href: "/pro/cfb/fair-lines",
        title: "KEI Lines",
        description:
          "Published CFB KEI (W0–W2). Aligns with Edge Board. Model column stays research.",
        cta: "View KEI status →",
        accent: "neutral",
      },
      {
        href: "/pro/cfb/line-curve",
        title: "Line Curve",
        description:
          "Research: buy/sell points vs the model margin distribution. Not a teaser calculator.",
        cta: "Open Line Curve →",
        accent: "gold",
      },
    ],
  },
  ncaam: {
    pathLabel: "Insights → Calculator → Methodology",
    pathSubtitle:
      "CBB January desk: cleared Insights, educational calculator, methodology. Boards stay honest-empty until a live as-of exists.",
    cards: [
      {
        href: "/insights/notes/cbb-market-vs-power",
        title: "Insights",
        description:
          "Cleared CBB process note plus doctrine. Pro notes are not yet published; Pro members will see them once released.",
        cta: "Open Insights →",
        accent: "gold",
        status: "active",
      },
      {
        href: "/pro/ncaam/calculator",
        title: "Odds calculator",
        description:
          "Educational spread, total, and moneyline math from prices you enter. Not live quotes.",
        cta: "Open calculator →",
        accent: "green",
        status: "active",
      },
      {
        href: "/methodology",
        title: "Methodology",
        description:
          "How the desk measures itself. Public — no invented performance figures.",
        cta: "Read methodology →",
        accent: "neutral",
        status: "active",
      },
    ],
    footerCards: [
      ...SHARED_FOOTER("ncaam"),
      {
        href: "/odds/ncaam",
        title: "Compare Odds",
        description:
          "Public shell. Empty rows and carried-without-quotes are not live odds.",
        cta: "Open odds compare →",
        accent: "gold",
      },
      {
        href: "/edge-board/ncaam",
        title: "Public Edge Board",
        description:
          "Public shell. Assemble stays gated. Empty is not a live board.",
        cta: "Open edge board →",
        accent: "green",
      },
    ],
  },
};

export function getSportDeskConfig(sportKey: string): SportDeskConfig {
  const key = sportKey as SportKey;
  if (key in DESK_BY_SPORT) {
    const desk = DESK_BY_SPORT[key];
    return {
      ...desk,
      cards: withoutCfbEdgeBoardHrefs(desk.cards),
      footerCards: withoutCfbEdgeBoardHrefs(desk.footerCards),
    };
  }
  return {
    pathLabel: "Fair Lines → Edges → Markets",
    pathSubtitle:
      "Translate market movement into clear model-versus-price decision support.",
    cards: withoutCfbEdgeBoardHrefs([
      stubFairLines(sportKey, "spread / total / ML"),
      stubEdges(sportKey, "Game edges pending model board connection."),
      supportsPropsFantasy(sportKey)
        ? stubThirdCard(
            sportKey,
            "Props",
            "Player props pending feed validation.",
          )
        : stubThirdCard(
            sportKey,
            "Markets",
            "Additional market views staged for this league.",
            `/pro/${sportKey}/execution`,
          ),
    ]),
    footerCards: withoutCfbEdgeBoardHrefs(SHARED_FOOTER(sportKey)),
  };
}

export function deskCardClassName(
  accent: DeskAccent,
  status: "active" | "placeholder",
): string {
  const pending = status === "placeholder" ? " opacity-90" : "";
  if (accent === "gold") {
    return `rounded-2xl border border-kos-gold/25 bg-kos-gold/5 p-5 transition hover:border-kos-gold/45 hover:bg-kos-gold/10${pending}`;
  }
  if (accent === "green") {
    return `rounded-2xl border border-edge-green/30 bg-edge-green/5 p-5 transition hover:border-edge-green/50 hover:bg-edge-green/10${pending}`;
  }
  return `rounded-2xl border border-white/12 bg-black/30 p-5 transition hover:border-kos-gold/40${pending}`;
}

export function footerCardClassName(accent: DeskAccent): string {
  if (accent === "gold") {
    return "rounded-2xl border border-kos-gold/25 bg-kos-gold/5 p-6 transition hover:border-kos-gold/45 hover:bg-kos-gold/10";
  }
  if (accent === "green") {
    return "rounded-2xl border border-edge-green/30 bg-linear-to-br from-edge-green/10 via-black/30 to-black/55 p-6 transition hover:border-edge-green/50 hover:bg-edge-green/10";
  }
  return "rounded-2xl border border-white/12 bg-black/30 p-6 transition hover:border-kos-gold/40";
}

export function footerTitleClassName(accent: DeskAccent): string {
  if (accent === "gold") return "text-xl font-semibold text-kos-gold";
  if (accent === "green") return "text-xl font-semibold text-edge-green";
  return "text-xl font-semibold text-kos-text";
}

export function footerCtaClassName(accent: DeskAccent): string {
  if (accent === "green")
    return "mt-4 inline-block text-sm font-semibold text-edge-green";
  return "mt-4 inline-block text-sm font-semibold text-kos-gold";
}
