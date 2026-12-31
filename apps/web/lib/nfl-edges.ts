import "server-only";
import { env } from "@/lib/config/env";
import {
  fetchNflFairLines,
  formatAmericanOdds,
  formatKickoff,
  formatSpread,
  formatTotal,
  type NflFairLineRow,
} from "@/lib/nfl-fair-lines";
import {
  fetchNflPropsBoard,
  formatConfidence,
  formatEdgeProb,
  formatPropNumber,
  propMarketLabel,
  type NflPropBoardRow,
} from "@/lib/nfl-props-board";
import { lookupCanonicalNflGameForTeam } from "@/lib/nfl-canonical-schedule";
import { resolveNflKickoffIso } from "@/lib/nfl-schedule-kickoff";
import {
  edgesMayShowPropRows,
  nflPropsSurfaceState,
} from "@/lib/nfl-props-surface";
import {
  formatSelectedSideLineEdge,
  formatSelectedSideProbEdge,
  pickEdgeMarketLine,
  reconcileHandicapCustomerEdge,
  reconcileMoneylineCustomerEdge,
  reconcileTotalCustomerEdge,
} from "@/lib/edge-board-customer-truth";
import {
  sanitizeNflSpread,
  sanitizeNflTotal,
} from "@/lib/nfl-market-line-hygiene";
import {
  applyNflFailClosedToDeskEdges,
  evaluateNflAssembleFailClosed,
  nflFailClosedGatesForLines,
  nflFailClosedProductionContract,
  sealNflFailClosedGate,
  type NflFailClosedContract,
  type NflFailClosedOverlay,
} from "@/lib/nfl-assemble-fail-closed";

export type {
  DeskEdgeRow,
  DeskMarketType,
  NflEdgesDeskResponse,
} from "@/lib/nfl-edges-desk-types";
import type {
  DeskEdgeRow,
  DeskMarketType,
  NflEdgesDeskResponse,
} from "@/lib/nfl-edges-desk-types";

function toNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function fairLineDeskConfidence(
  row: NflFairLineRow,
  market: "ml" | "spread" | "total",
): number | null {
  const decision = row.decision;
  if (!decision) return null;
  const perMarket =
    market === "spread"
      ? decision.spread?.modelConfidence?.score
      : market === "total"
        ? decision.total?.modelConfidence?.score
        : null;
  if (perMarket != null && Number.isFinite(perMarket)) return perMarket;
  const rowLevel = decision.modelConfidence?.score;
  return rowLevel != null && Number.isFinite(rowLevel) ? rowLevel : null;
}

/** Pure: turn a fair-lines row into zero or more actionable desk edges. */
export function deskEdgesFromFairLine(
  row: NflFairLineRow,
  opts: {
    minProbEdge: number;
    minLineEdge: number;
    requestSeason?: number | null;
    /** When set, strip desk edges the assemble gate would hide. `false` skips. */
    failClosed?: NflFailClosedContract | false;
    failClosedIndependent?: boolean;
    failClosedOverlays?: NflFailClosedOverlay[];
  },
): DeskEdgeRow[] {
  const { minProbEdge, minLineEdge } = opts;
  if (!row.marketJoined) return [];
  const matchup = `${row.awayAbbr} @ ${row.homeAbbr}`;
  const payloadSeason = row.season;
  const seasonType = row.seasonType;
  const kickoff = resolveNflKickoffIso({
    gameId: row.gameId,
    season:
      payloadSeason == null || payloadSeason === 0
        ? (opts.requestSeason ?? payloadSeason)
        : payloadSeason,
    seasonType:
      seasonType === "PRE" || seasonType === "REG" || seasonType === "POST"
        ? seasonType
        : null,
    week: row.week,
    awayAbbr: row.awayAbbr,
    homeAbbr: row.homeAbbr,
    startTime: row.startTime,
    gameDate: row.gameDate,
  });
  const out: DeskEdgeRow[] = [];

  if (row.mlEdgeProb !== null && Math.abs(row.mlEdgeProb) >= minProbEdge) {
    // ML has its own formula (prob pts) — never abs(fairAmerican−marketAmerican).
    const ml = reconcileMoneylineCustomerEdge({
      signedProbEdge: row.mlEdgeProb,
    });
    if (ml.status === "ok" && ml.advantage != null && ml.side != null) {
      const homeSide = ml.side === "Home";
      out.push({
        id: `${row.gameId}-ml`,
        marketType: "ml",
        matchupOrPlayer: matchup,
        detail: "Moneyline",
        kosedgeLine: formatAmericanOdds(
          homeSide ? row.fairHomeMl : row.fairAwayMl,
        ),
        marketLine: formatAmericanOdds(
          homeSide ? row.marketHomeMl : row.marketAwayMl,
        ),
        // Positive selected-side magnitude only (customer-truth contract).
        edge: ml.advantage,
        edgeDisplay: formatSelectedSideProbEdge(ml.advantage),
        side: ml.side,
        confidence: fairLineDeskConfidence(row, "ml"),
        kickoff,
        source: "fair-lines",
      });
    }
  }

  if (row.spreadEdge !== null && Math.abs(row.spreadEdge) >= minLineEdge) {
    // Market painted MUST be the stake/compare line used for spread_edge — not consensus alone.
    const marketForEdge = pickEdgeMarketLine({
      stake: row.stakeSpreadHome,
      dk: row.dkSpreadHome,
      fd: row.fdSpreadHome,
      market: row.marketSpreadHome,
      best: row.bestSpreadHome,
      sanitize: (n) => sanitizeNflSpread(n).value,
    });
    const fair = row.spreadHome ?? row.handicapSpreadHome;
    const reconciled = reconcileHandicapCustomerEdge({
      fairLine: fair,
      marketLine: marketForEdge,
      claimedEdge: row.spreadEdge,
    });
    // Fail closed on Fair/Book/Edge disagreement — no painted edge chrome.
    if (
      reconciled.status === "ok" &&
      reconciled.advantage != null &&
      reconciled.side != null &&
      reconciled.advantage >= minLineEdge
    ) {
      out.push({
        id: `${row.gameId}-spread`,
        marketType: "spread",
        matchupOrPlayer: matchup,
        detail: "Spread",
        kosedgeLine: formatSpread(reconciled.fairLine),
        marketLine: formatSpread(reconciled.marketLine),
        edge: reconciled.advantage,
        edgeDisplay: formatSelectedSideLineEdge(reconciled.advantage, "pts"),
        side: reconciled.side,
        confidence: fairLineDeskConfidence(row, "spread"),
        kickoff,
        source: "fair-lines",
      });
    }
  }

  if (row.totalEdge !== null && Math.abs(row.totalEdge) >= minLineEdge) {
    // Totals: own formula; market = stake close used for total_edge.
    const marketForEdge = pickEdgeMarketLine({
      stake: row.stakeTotal,
      dk: row.dkTotal,
      fd: row.fdTotal,
      market: row.marketTotal,
      best: row.bestTotal,
      sanitize: (n) => sanitizeNflTotal(n).value,
    });
    const fair = row.totalMean ?? row.handicapTotal;
    const reconciled = reconcileTotalCustomerEdge({
      fairTotal: fair,
      marketTotal: marketForEdge,
      claimedEdge: row.totalEdge,
    });
    if (
      reconciled.status === "ok" &&
      reconciled.advantage != null &&
      reconciled.side != null &&
      reconciled.advantage >= minLineEdge
    ) {
      out.push({
        id: `${row.gameId}-total`,
        marketType: "total",
        matchupOrPlayer: matchup,
        detail: "Total",
        kosedgeLine: formatTotal(reconciled.fairTotal),
        marketLine: formatTotal(reconciled.marketTotal),
        edge: reconciled.advantage,
        edgeDisplay: formatSelectedSideLineEdge(reconciled.advantage, "pts"),
        side: reconciled.side,
        confidence: fairLineDeskConfidence(row, "total"),
        kickoff,
        source: "fair-lines",
      });
    }
  }

  const failClosedContract = opts.failClosed;
  if (failClosedContract) {
    const gate = sealNflFailClosedGate(
      evaluateNflAssembleFailClosed(
        row,
        failClosedContract,
        opts.failClosedOverlays,
      ),
      opts.failClosedIndependent ?? false,
    );
    return applyNflFailClosedToDeskEdges(out, gate);
  }

  return out;
}

/** Pure: prop board row → best-side desk edge when market joined and above threshold. */
export function deskEdgeFromPropRow(
  row: NflPropBoardRow,
  opts: { minProbEdge: number; minConfidence: number },
): DeskEdgeRow | null {
  const { minProbEdge, minConfidence } = opts;
  if (!row.marketJoined) return null;
  if (row.confidence !== null && row.confidence < minConfidence) return null;

  const over = row.edgeOver;
  const under = row.edgeUnder;
  // Lean follows model − line: positive Over edge → Over; positive Under → Under.
  // Never pick Over on a symmetric abs-tie when the model is below the book.
  const overPos = over !== null && over > 0 ? over : -1;
  const underPos = under !== null && under > 0 ? under : -1;
  if (overPos < minProbEdge && underPos < minProbEdge) {
    // Fallback: signed model vs line when edge probs are tied/missing.
    if (
      row.modelMean !== null &&
      row.line !== null &&
      Math.abs(row.modelMean - row.line) >= 1e-9
    ) {
      const takeOver = row.modelMean > row.line;
      const signed =
        takeOver && over !== null
          ? over
          : !takeOver && under !== null
            ? under
            : row.modelMean - row.line;
      const advantage = Math.abs(signed);
      if (advantage < minProbEdge) return null;
      const kickoff =
        lookupCanonicalNflGameForTeam({
          week: row.week,
          teamAbbr: row.team,
        })?.kickoff_utc ?? null;
      return {
        id: `${row.playerId ?? row.playerName}-${row.marketKey}-${row.week}`,
        marketType: "props",
        matchupOrPlayer: row.playerName,
        detail: `${propMarketLabel(row.marketKey)} · ${row.team}`,
        kosedgeLine: formatPropNumber(row.modelMean),
        marketLine: formatPropNumber(row.line),
        edge: advantage,
        edgeDisplay: formatSelectedSideProbEdge(advantage),
        side: takeOver ? "Over" : "Under",
        confidence: row.confidence,
        kickoff,
        source: "props",
      };
    }
    return null;
  }

  const takeOver = overPos >= underPos && overPos > 0;
  const edge = takeOver ? (over ?? 0) : (under ?? 0);
  if (edge <= 0 || Math.abs(edge) < minProbEdge) return null;
  const advantage = Math.abs(edge);

  const kickoff =
    lookupCanonicalNflGameForTeam({
      week: row.week,
      teamAbbr: row.team,
    })?.kickoff_utc ?? null;

  return {
    id: `${row.playerId ?? row.playerName}-${row.marketKey}-${row.week}`,
    marketType: "props",
    matchupOrPlayer: row.playerName,
    detail: `${propMarketLabel(row.marketKey)} · ${row.team}`,
    kosedgeLine: formatPropNumber(row.modelMean),
    marketLine: formatPropNumber(row.line),
    edge: advantage,
    edgeDisplay: formatSelectedSideProbEdge(advantage),
    side: takeOver ? "Over" : "Under",
    confidence: row.confidence,
    kickoff,
    source: "props",
  };
}

function normalizeEdgesTodayRow(
  raw: Record<string, unknown>,
  minProbEdge: number,
): DeskEdgeRow | null {
  const mlEdge = toNumberOrNull(raw.ml_edge_prob);
  if (mlEdge === null || Math.abs(mlEdge) < minProbEdge) return null;
  const ml = reconcileMoneylineCustomerEdge({ signedProbEdge: mlEdge });
  if (ml.status !== "ok" || ml.advantage == null || ml.side == null)
    return null;
  const home = String(raw.home_team ?? "Home");
  const away = String(raw.away_team ?? "Away");
  const homeSide = ml.side === "Home";
  return {
    id: `${String(raw.game_id ?? "game")}-today-ml`,
    marketType: "ml",
    matchupOrPlayer: `${away} @ ${home}`,
    detail: "Moneyline (today)",
    kosedgeLine: formatAmericanOdds(
      toNumberOrNull(homeSide ? raw.fair_home_ml : raw.fair_away_ml),
    ),
    marketLine: formatAmericanOdds(
      toNumberOrNull(homeSide ? raw.market_home_ml : raw.market_away_ml),
    ),
    edge: ml.advantage,
    edgeDisplay: formatSelectedSideProbEdge(ml.advantage),
    side: ml.side,
    confidence: toNumberOrNull(raw.confidence_score),
    kickoff: typeof raw.start_time === "string" ? raw.start_time : null,
    source: "edges-today",
  };
}

async function fetchNflEdgesToday(params: {
  minMlEdgeProb?: number;
  minConfidenceScore?: number;
}): Promise<{ rows: DeskEdgeRow[]; error?: string }> {
  const base = env.MODEL_SERVICE_URL;
  if (!base) return { rows: [], error: "MODEL_SERVICE_URL is not configured." };

  const url = new URL(`${base.replace(/\/+$/, "")}/nfl/edges/today`);
  if (params.minMlEdgeProb != null) {
    url.searchParams.set("min_ml_edge_prob", String(params.minMlEdgeProb));
  }
  if (params.minConfidenceScore != null) {
    url.searchParams.set(
      "min_confidence_score",
      String(params.minConfidenceScore),
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(url.toString(), {
      cache: "no-store",
      signal: controller.signal,
      headers: {
        accept: "application/json",
        ...(env.INTERNAL_API_SECRET
          ? { "x-kosedge-secret": env.INTERNAL_API_SECRET }
          : {}),
      },
    });
    if (!response.ok) {
      return { rows: [], error: `Model service returned ${response.status}.` };
    }
    const payload = (await response.json()) as {
      edges?: Array<Record<string, unknown>>;
    };
    const edges = Array.isArray(payload.edges) ? payload.edges : [];
    const rows = edges
      .map((raw) => normalizeEdgesTodayRow(raw, params.minMlEdgeProb ?? 0.02))
      .filter((row): row is DeskEdgeRow => row !== null);
    return { rows };
  } catch {
    return { rows: [], error: "Unable to reach model service." };
  } finally {
    clearTimeout(timeout);
  }
}

export function filterDeskRows(
  rows: DeskEdgeRow[],
  market: DeskMarketType,
): DeskEdgeRow[] {
  const filtered =
    market === "all" ? rows : rows.filter((row) => row.marketType === market);
  return [...filtered].sort((a, b) => Math.abs(b.edge) - Math.abs(a.edge));
}

export async function fetchNflEdgesDesk(params: {
  season: number;
  week: number;
  market?: DeskMarketType;
  minProbEdge?: number;
  minLineEdge?: number;
  minConfidence?: number;
  daysAhead?: number;
  propLimit?: number;
  /** Fair-lines upstream abort (page-data uses pageData budget). */
  timeoutMs?: number;
  /**
   * Page-data: fair-lines timeout/transport throws so the route can 503/504
   * instead of returning a desk with fairLinesError + null marketAsOf.
   */
  throwOnTransportError?: boolean;
}): Promise<NflEdgesDeskResponse> {
  const market = params.market ?? "all";
  const minProbEdge = params.minProbEdge ?? 0.02;
  const minLineEdge = params.minLineEdge ?? 1.0;
  const minConfidence = params.minConfidence ?? 0;
  const daysAhead = params.daysAhead ?? 120;

  const [fairBoard, todayBoard, propsBoard] = await Promise.all([
    fetchNflFairLines({
      season: params.season,
      daysAhead,
      timeoutMs: params.timeoutMs,
      throwOnTransportError: params.throwOnTransportError,
    }),
    fetchNflEdgesToday({
      minMlEdgeProb: minProbEdge,
      minConfidenceScore: minConfidence > 0 ? minConfidence : undefined,
    }),
    fetchNflPropsBoard({
      season: params.season,
      week: params.week,
      minAbsEdge: minProbEdge,
      minConfidence: minConfidence > 0 ? minConfidence : undefined,
      limit: params.propLimit ?? 500,
    }),
  ]);

  // Desk week is authoritative — do not mix forward-week fair-lines into W1.
  const weekLines = fairBoard.lines.filter(
    (line) => line.week == null || line.week === params.week,
  );
  const lineGates = nflFailClosedGatesForLines(weekLines, {
    contract: (line) =>
      nflFailClosedProductionContract(line, {
        expectedModelVersion: fairBoard.modelVersion,
      }),
    independent: false,
  });
  const fairEdges = weekLines.flatMap((line, i) => {
    const raw = deskEdgesFromFairLine(line, {
      minProbEdge,
      minLineEdge,
      requestSeason: params.season,
      failClosed: nflFailClosedProductionContract(line, {
        expectedModelVersion: fairBoard.modelVersion,
      }),
      failClosedIndependent: false,
    });
    const gate = lineGates[i];
    return gate ? applyNflFailClosedToDeskEdges(raw, gate) : [];
  });
  const fairMlGameIds = new Set(
    fairEdges
      .filter((edge) => edge.marketType === "ml")
      .map((edge) => edge.id.replace(/-ml$/, "")),
  );
  const todayGated = todayBoard.rows.filter((row) => {
    const line = weekLines.find(
      (candidate) =>
        row.id === `${candidate.gameId}-today-ml` ||
        row.id === `${candidate.gameId}-ml` ||
        row.id.startsWith(`${candidate.gameId}-`),
    );
    if (!line) return false;
    const gate = sealNflFailClosedGate(
      evaluateNflAssembleFailClosed(
        line,
        nflFailClosedProductionContract(line, {
          expectedModelVersion: fairBoard.modelVersion,
        }),
      ),
      false,
    );
    return gate.ml.ok;
  });
  const mergedGame = [
    ...fairEdges,
    ...todayGated.filter((row) => {
      const gameId = row.id.replace(/-today-ml$/, "").replace(/-ml$/, "");
      return !fairMlGameIds.has(gameId);
    }),
  ];

  const propSurface = nflPropsSurfaceState(propsBoard);
  const propEdges = edgesMayShowPropRows(propSurface)
    ? propsBoard.rows.flatMap((row) => {
        const desk = deskEdgeFromPropRow(row, {
          minProbEdge,
          minConfidence,
        });
        if (!desk) return [];
        const line = weekLines.find((candidate) => {
          const team = String(row.team ?? "").toUpperCase();
          return (
            candidate.homeAbbr.toUpperCase() === team ||
            candidate.awayAbbr.toUpperCase() === team
          );
        });
        if (!line) return [];
        const gate = sealNflFailClosedGate(
          evaluateNflAssembleFailClosed(
            line,
            nflFailClosedProductionContract(line, {
              expectedModelVersion: fairBoard.modelVersion,
            }),
          ),
          false,
        );
        if (!gate.spread.ok && !gate.total.ok && !gate.ml.ok) return [];
        return [desk];
      })
    : [];

  const allRows = filterDeskRows([...mergedGame, ...propEdges], market);

  // Model odds_as_of only (Aug 21 stored capture is honest; never request clock).
  const marketAsOf = fairBoard.oddsAsOf?.trim() || null;
  const marketBooks = (fairBoard.diagnostics.bookmakers ?? []).filter(Boolean);

  return {
    season: params.season,
    week: params.week,
    count: allRows.length,
    rows: allRows,
    filters: { market, minProbEdge, minLineEdge, minConfidence },
    propsSurface: propSurface,
    marketAsOf,
    marketBooks,
    diagnostics: {
      gameCandidates: mergedGame.length,
      propCandidates: propEdges.length,
      fairLinesError: fairBoard.error,
      edgesTodayError: todayBoard.error,
      propsError: propsBoard.error,
    },
  };
}

export {
  formatAmericanOdds,
  formatConfidence,
  formatEdgeProb,
  formatKickoff,
  formatPropNumber,
  formatSpread,
  formatTotal,
};
