import type { SportKey } from "@/lib/sports";
import type { RetentionAlertEvent } from "./types";

/** Frozen DEV clock so report + preview tests are deterministic. */
export const SYNTHETIC_NOW_ISO = "2026-12-31T16:00:00.000Z";

export type SyntheticTeam = {
  id: string;
  sportKey: SportKey;
  slug: string;
  name: string;
  abbr: string;
};

export type SyntheticGame = {
  id: string;
  sportKey: SportKey;
  slug: string;
  label: string;
  homeTeamId: string;
  awayTeamId: string;
  startTime: string;
  openSpreadHome: number;
  currentSpreadHome: number;
  openTotal: number;
  currentTotal: number;
};

export type SyntheticInsight = {
  id: string;
  sportKey: SportKey;
  title: string;
  publishedAt: string;
  teamIds: string[];
  gameId?: string;
  bottomLine: string;
};

/**
 * CFB DEV catalog only — NFL remaining NO-GO for live boards.
 * These rows are invented fixtures, not sealed season files.
 */
export const SYNTHETIC_TEAMS: SyntheticTeam[] = [
  {
    id: "team_osu",
    sportKey: "cfb",
    slug: "ohio-state",
    name: "Ohio State Buckeyes",
    abbr: "OSU",
  },
  {
    id: "team_mich",
    sportKey: "cfb",
    slug: "michigan",
    name: "Michigan Wolverines",
    abbr: "MICH",
  },
  {
    id: "team_ore",
    sportKey: "cfb",
    slug: "oregon",
    name: "Oregon Ducks",
    abbr: "ORE",
  },
  {
    id: "team_penn",
    sportKey: "cfb",
    slug: "penn-state",
    name: "Penn State Nittany Lions",
    abbr: "PSU",
  },
];

export const SYNTHETIC_GAMES: SyntheticGame[] = [
  {
    id: "game_osu_mich",
    sportKey: "cfb",
    slug: "ohio-state-michigan",
    label: "Michigan at Ohio State",
    homeTeamId: "team_osu",
    awayTeamId: "team_mich",
    startTime: "2026-12-31T16:45:00.000Z",
    openSpreadHome: -7.5,
    currentSpreadHome: -10.0,
    openTotal: 48.5,
    currentTotal: 49.0,
  },
  {
    id: "game_ore_psu",
    sportKey: "cfb",
    slug: "oregon-penn-state",
    label: "Penn State at Oregon",
    homeTeamId: "team_ore",
    awayTeamId: "team_penn",
    startTime: "2026-12-31T20:00:00.000Z",
    openSpreadHome: -3.0,
    currentSpreadHome: -3.5,
    openTotal: 54.5,
    currentTotal: 54.5,
  },
];

export const SYNTHETIC_INSIGHTS: SyntheticInsight[] = [
  {
    id: "insight_osu_line",
    sportKey: "cfb",
    title: "DEV: Ohio State spread steam after injury confirmation",
    publishedAt: "2026-12-31T14:10:00.000Z",
    teamIds: ["team_osu", "team_mich"],
    gameId: "game_osu_mich",
    bottomLine:
      "Synthetic desk note: home spread moved 2.5 points; treat as DEV only.",
  },
  {
    id: "insight_stale",
    sportKey: "cfb",
    title: "DEV: Week-old Oregon tempo note",
    publishedAt: "2026-12-20T12:00:00.000Z",
    teamIds: ["team_ore"],
    gameId: "game_ore_psu",
    bottomLine: "Outside the new-insight lookback window.",
  },
];

export function syntheticCatalog() {
  return {
    source: "synthetic" as const,
    sportKey: "cfb" as SportKey,
    now: SYNTHETIC_NOW_ISO,
    teams: SYNTHETIC_TEAMS,
    games: SYNTHETIC_GAMES,
    insights: SYNTHETIC_INSIGHTS,
  };
}

export function syntheticAlertEvents(): RetentionAlertEvent[] {
  const events: RetentionAlertEvent[] = [];

  for (const game of SYNTHETIC_GAMES) {
    events.push({
      type: "line_move",
      id: `evt_spread_${game.id}`,
      sportKey: game.sportKey,
      gameId: game.id,
      teamIds: [game.homeTeamId, game.awayTeamId],
      market: "spread",
      openLine: game.openSpreadHome,
      currentLine: game.currentSpreadHome,
      asOf: SYNTHETIC_NOW_ISO,
      label: `${game.label} spread ${game.openSpreadHome} → ${game.currentSpreadHome}`,
    });
    events.push({
      type: "line_move",
      id: `evt_total_${game.id}`,
      sportKey: game.sportKey,
      gameId: game.id,
      teamIds: [game.homeTeamId, game.awayTeamId],
      market: "total",
      openLine: game.openTotal,
      currentLine: game.currentTotal,
      asOf: SYNTHETIC_NOW_ISO,
      label: `${game.label} total ${game.openTotal} → ${game.currentTotal}`,
    });
    events.push({
      type: "game_start",
      id: `evt_start_${game.id}`,
      sportKey: game.sportKey,
      gameId: game.id,
      teamIds: [game.homeTeamId, game.awayTeamId],
      startTime: game.startTime,
      label: game.label,
    });
  }

  for (const insight of SYNTHETIC_INSIGHTS) {
    events.push({
      type: "new_insight",
      id: `evt_insight_${insight.id}`,
      sportKey: insight.sportKey,
      insightId: insight.id,
      teamIds: insight.teamIds,
      gameId: insight.gameId,
      title: insight.title,
      publishedAt: insight.publishedAt,
    });
  }

  return events;
}
