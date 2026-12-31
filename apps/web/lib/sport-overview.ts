/**
 * Shared At-a-Glance copy for sport Overview pages.
 */

import { getSportDeskConfig } from "@/lib/pro-sport-desk";
import { ARCHIVED_PRO_DESK_NOTE_COPY } from "@/lib/winter-basketball-desk";

export type GlanceItem = {
  href: string;
  title: string;
  body: string;
};

const GLANCE: Record<string, GlanceItem[]> = {
  ncaam: [
    {
      href: "/insights/notes/cbb-market-vs-power",
      title: "Insights",
      body: ARCHIVED_PRO_DESK_NOTE_COPY,
    },
    {
      href: "/pro/ncaam/calculator",
      title: "Odds calculator",
      body: "Educational spread, total, and moneyline math from prices you enter.",
    },
    {
      href: "/methodology",
      title: "Methodology",
      body: "How the desk measures itself. No invented performance figures.",
    },
    {
      href: "/pro/power-ratings/ncaam",
      title: "Power Ratings",
      body: "Strength tiers for slate scanning — research, not a bet card.",
    },
  ],
  cfb: [
    {
      href: "/pro/cfb/slate?week=1",
      title: "1. Official slate",
      body: "Week 0 / Week 1 ESPN board — open any FBS row in Project Game.",
    },
    {
      href: "/pro/cfb/project-game",
      title: "2. Project Game",
      body: "Model research-fair. KEI when the game is on the W0–W2 slate.",
    },
    {
      href: "/pro/cfb/projections",
      title: "3. Projections",
      body: "Frozen N=10,000 win totals. Futures on a separate desk.",
    },
    {
      href: "/pro/cfb/futures",
      title: "4. Futures",
      body: "Natty · CFP · conference titles from our paths.",
    },
  ],
  nba: [
    {
      href: "/insights/notes/nba-process-note-thin-slate",
      title: "Insights",
      body: ARCHIVED_PRO_DESK_NOTE_COPY,
    },
    {
      href: "/pro/nba/calculator",
      title: "Odds calculator",
      body: "Educational spread, total, and moneyline math from prices you enter.",
    },
    {
      href: "/methodology",
      title: "Methodology",
      body: "How the desk measures itself. No invented performance figures.",
    },
    {
      href: "/pro/nba/fair-lines",
      title: "Fair Lines",
      body: "Research desk. Honest unavailable when the model join is down.",
    },
  ],
  mlb: [
    {
      href: "/pro/mlb/fair-lines",
      title: "Model vs Market",
      body: "ML, totals, and run-line fair values for today’s slate.",
    },
    {
      href: "/pro/mlb/fair-lines?focus=run-line",
      title: "Run Line",
      body: "Cover probabilities from the same projection set.",
    },
    {
      href: "/pro/mlb/edges",
      title: "SP & Bullpen",
      body: "Edges framed by starter quality and relief leverage.",
    },
    {
      href: "/pro/mlb/teams",
      title: "Park Factors",
      body: "Team hubs with park and pitcher context.",
    },
  ],
  nhl: [
    {
      href: "/edge-board/nhl",
      title: "Edge Board",
      body: "Open vs Best with Ch4 KEI — tags PASS until trusted Best clears.",
    },
    {
      href: "/pro/nhl/fantasy",
      title: "Fantasy",
      body: "Ch5 PlayerProjection means scored into kos_default_points.",
    },
    {
      href: "/pro/nhl/props",
      title: "Props (dark)",
      body: "Proj vs line only — zero PLAY / LEAN until a tag PR.",
    },
    {
      href: "/pro/nhl/goalies",
      title: "Goalie Desk",
      body: "Starter confirmation sensitivity for totals and ML.",
    },
  ],
  wnba: [
    {
      href: "/edge-board/wnba",
      title: "Edge Board",
      body: "Open vs Best with Ch4 KEI — tags PASS until trusted Best clears.",
    },
    {
      href: "/pro/wnba/fantasy",
      title: "Fantasy",
      body: "Ch5 PlayerProjection means scored into kos_default_points.",
    },
    {
      href: "/pro/wnba/props",
      title: "Props (dark)",
      body: "Proj vs line only — zero PLAY / LEAN until a tag PR.",
    },
    {
      href: "/pro/wnba/fair-lines",
      title: "Fair Lines",
      body: "Team KEI baselines beside the market board.",
    },
  ],
};

export function getSportGlance(sportKey: string): GlanceItem[] {
  if (GLANCE[sportKey]) return GLANCE[sportKey]!;
  const desk = getSportDeskConfig(sportKey);
  return desk.cards.map((c) => ({
    href: c.href,
    title: c.title,
    body: c.description,
  }));
}
