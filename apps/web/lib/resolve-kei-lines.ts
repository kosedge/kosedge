/**
 * Resolve KEI games for a sport. NFL prefers live Kosedge fair-lines
 * (spread_home / total_mean); MLB/NBA/WNBA prefer model-service fair-lines;
 * others fall back to kei_lines_{sport}.json.
 *
 * Unified shape: handicap_* = KEI product line; model_* = pure sim when available.
 * Edgeboard always merges handicap (identity fallback via applyHandicapIdentity).
 *
 * Model vs KEI honesty (2026-08):
 * - MLB: real split — model_* = first daily PA sim snapshot; handicap_* = nowcast re-sim.
 * - NFL: real split when blend applied — model_* = pre-market-blend MC fair;
 *   handicap_* = published post-blend (+ totals cal). ML/win = identity (no pre-blend ML).
 *   Missing model_* → identity via applyHandicapIdentity. Never invent stub deltas.
 * - NBA / WNBA: published fair lines → handicap; model_* identity until API exposes split.
 * - NCAAM: kei_lines_ncaam.json → handicap (identity).
 * - CFB: kei_lines_cfb.json — handicap = published KEI; model_* = research fair.
 * - NHL: Ch4 team KEI via model-service /nhl/fair-lines (puck + total).
 */

import "server-only";

import { applyHandicapIdentity, type KeiLineGame } from "@/lib/kei-lines";
import { getKeiLines } from "@/lib/kei-lines";
import { fetchMlbFairLines } from "@/lib/mlb-fair-lines";
import { keiGamesFromMlbFairLines } from "@/lib/mlb-kei-from-fair-lines";
import { fetchNbaFairLines } from "@/lib/nba-fair-lines";
import { keiGamesFromNbaFairLines } from "@/lib/nba-kei-from-fair-lines";
import { fetchNhlFairLines } from "@/lib/nhl-fair-lines";
import { keiGamesFromNhlFairLines } from "@/lib/nhl-kei-from-fair-lines";
import { fetchNflFairLines, type NflFairLineRow } from "@/lib/nfl-fair-lines";
import {
  evaluateCfbSubscriberForecastReleaseForRequest,
  evaluateNflSubscriberForecastReleaseForRequest,
} from "@/lib/football-internal-qa";
import { observeForecastArtifact } from "@/lib/football-cert-manifest";
import { presentNflFailClosedFairLinesBoard } from "@/lib/nfl-assemble-fail-closed";
import { fetchWnbaFairLines } from "@/lib/wnba-fair-lines";
import { keiGamesFromWnbaFairLines } from "@/lib/wnba-kei-from-fair-lines";

const NFL_KEI_SEASON = 2026;

/**
 * Map NFL fair-lines → KEI games.
 * Handicap (KEI) = published spread_home / total_mean (post-blend product).
 * Model = pre-blend research when API provides modelSpreadHome / modelTotal;
 * otherwise leave unset → applyHandicapIdentity (identity). Edge Board tags
 * use handicap only.
 */
export function keiGamesFromNflFairLines(
  lines: NflFairLineRow[],
): KeiLineGame[] {
  return lines.map((line) => {
    const handicapSpread = line.handicapSpreadHome ?? line.spreadHome;
    const handicapTotal = line.handicapTotal ?? line.totalMean;
    const handicapHomeMl = line.handicapHomeMl ?? line.fairHomeMl;
    const handicapAwayMl = line.handicapAwayMl ?? line.fairAwayMl;
    const handicapWin = line.handicapHomeWinProb ?? line.homeWinProb;

    // Only pass model_* when the API explicitly provided them (typed fields).
    // normalizeFairLine identity-fills model from handicap when API omits them;
    // that still means Model === KEI, which applyHandicapIdentity also yields.
    const modelSpread = line.modelSpreadHome ?? undefined;
    const modelTotal = line.modelTotal ?? undefined;

    return applyHandicapIdentity({
      id: line.gameId,
      homeTeam: line.homeTeam,
      awayTeam: line.awayTeam,
      homeAbbr: line.homeAbbr,
      awayAbbr: line.awayAbbr,
      commenceTime:
        // Single kickoff source shared with Edge Board / Weekly Slate.
        line.startTime ?? line.gameDate ?? undefined,
      period: "fg",
      handicapSpreadHome: handicapSpread,
      handicapTotal,
      handicapHomeMl,
      handicapAwayMl,
      handicapHomeWinProb: handicapWin,
      projSpreadHome: handicapSpread,
      projTotal: handicapTotal,
      projHomeMl: handicapHomeMl,
      projAwayMl: handicapAwayMl,
      homeWinProb: handicapWin,
      modelSpreadHome: modelSpread,
      modelTotal,
      modelHomeMl: line.modelHomeMl ?? undefined,
      modelAwayMl: line.modelAwayMl ?? undefined,
      modelHomeWinProb: line.modelHomeWinProb ?? undefined,
    });
  });
}

export async function resolveKeiGames(
  sportKey: string,
): Promise<KeiLineGame[]> {
  const sport = sportKey.toLowerCase();

  if (sport === "nfl") {
    // Option B: this lib consumer cannot bind a served payload yet.
    // evaluate-without-observed stays CLOSED (observed_binding_unavailable)
    // even under a valid signed cert. Opening needs its own PR + IMV.
    const stamp = await evaluateNflSubscriberForecastReleaseForRequest();
    if (!stamp.allowed) return [];
    try {
      const board = await fetchNflFairLines({
        season: NFL_KEI_SEASON,
        daysAhead: 120,
        includePastDays: 7,
      });
      if (board.error || board.lines.length === 0) {
        return [];
      }
      const observed = observeForecastArtifact(
        board.modelVersion || null,
        board.lines,
      );
      const bound =
        await evaluateNflSubscriberForecastReleaseForRequest(observed);
      if (!bound.allowed) return [];
      return keiGamesFromNflFairLines(
        presentNflFailClosedFairLinesBoard(board.lines, {
          expectedModelVersion: board.modelVersion,
        }),
      );
    } catch {
      // NFL: never fall through to the file-KEI export.
      return [];
    }
  }

  if (sport === "cfb" || sport === "ncaaf") {
    // Option B: closed until bound (observed_binding_unavailable).
    const stamp = await evaluateCfbSubscriberForecastReleaseForRequest();
    if (!stamp.allowed) return [];
  }

  if (sport === "mlb") {
    try {
      const board = await fetchMlbFairLines();
      if (board.lines.length > 0) {
        return keiGamesFromMlbFairLines(board.lines);
      }
    } catch {
      // fall through to file export
    }
  }

  if (sport === "nba") {
    try {
      const board = await fetchNbaFairLines({
        daysAhead: 14,
        source: "auto",
      });
      if (board.lines.length > 0) {
        return keiGamesFromNbaFairLines(board.lines);
      }
    } catch {
      // fall through to file export
    }
  }

  if (sport === "wnba") {
    try {
      const board = await fetchWnbaFairLines({
        daysAhead: 30,
        source: "auto",
      });
      if (board.lines.length > 0) {
        return keiGamesFromWnbaFairLines(board.lines);
      }
    } catch {
      // fall through to file export
    }
  }

  if (sport === "nhl") {
    try {
      const board = await fetchNhlFairLines({
        // Reach opening night (e.g. Sep 29) from early-Sep desks.
        daysAhead: 60,
        source: "auto",
      });
      if (board.lines.length > 0) {
        return keiGamesFromNhlFairLines(board.lines);
      }
    } catch {
      // fall through to file export
    }
  }

  return getKeiLines(sport);
}
