/**
 * T6 synthetic fail-closed fixtures — NFL edge / fair-line display path.
 *
 * Invented matchup only. No season files, no data/ directory, no live books.
 * Control row is a two-way pregame market that the assemble path will paint
 * when every required field is valid. Mutations then ask whether the same
 * path fails closed.
 */

import type { EdgeBoardRow } from "@kosedge/contracts";
import type { NflFairLineRow } from "@/lib/nfl-fair-lines";
import {
  fairLinesToEdgeBoardRows,
  overlayOddsOntoFairLineRows,
} from "@/lib/nfl-edge-board-from-fair-lines";
import { applyTotalIdentityGateToRows } from "@/lib/edge-board-total-identity-gate";
import { deskEdgesFromFairLine } from "@/lib/nfl-edges";
import { rememberEdgeBoardLinesAsOf } from "@/lib/edge-board-assemble-honesty";
import {
  NFL_EDGE_BOARD_PUBLIC_ENABLED,
  NFL_EDGE_BOARD_UNAVAILABLE_CODE,
  footballPublicNumbersAssembleUnavailablePayload,
  isFootballPublicNumbersDisabled,
  isNflFairLinesCustomerSurfaceClosed,
} from "@/lib/cfb-edge-board-public";
import {
  applyNflFailClosedToDeskEdges,
  assembleNflFailClosedBoardRows,
  clearNflFailClosedLastGood,
  nflFailClosedProductionContract,
  presentNflFailClosedFairLines,
  type NflFailClosedContract,
  type NflFailClosedContractResolver,
  type NflFailClosedMarket,
} from "@/lib/nfl-assemble-fail-closed";

export const T6_INPUTS = [
  "forecast_mean",
  "forecast_sd",
  "market_prices",
  "kickoff_time",
  "provenance_time",
  "book_identity",
  "model_version",
  "win_prob",
] as const;

export const T6_MODES = [
  "missing",
  "null",
  "nan",
  "stale_timestamp",
  "wrong_type",
  "out_of_range_odds",
  "one_sided_market",
  "mismatched_game_id",
  "infinity",
  "neg_zero",
  "numeric_string",
] as const;

export const T6_EXTRA_CELLS = [
  { input: "duplicate_game_id", mode: "mismatched_game_id" },
  { input: "orientation", mode: "mismatched_game_id" },
  { input: "as_of_after_kickoff", mode: "stale_timestamp" },
  { input: "mixed_slate", mode: "one_sided_market" },
  { input: "total_spread_mixup", mode: "out_of_range_odds" },
  { input: "empty_array", mode: "missing" },
] as const;

export type T6Input =
  | (typeof T6_INPUTS)[number]
  | (typeof T6_EXTRA_CELLS)[number]["input"];
export type T6Mode = (typeof T6_MODES)[number];
export type T6Status = "PASS" | "FAIL" | "NOT-COVERED";

export const T6_NOW_ISO = "2026-12-31T16:42:00.000Z";
export const T6_NOW_MS = Date.parse(T6_NOW_ISO);
/** Pregame kickoff after the frozen now. */
export const T6_KICKOFF_ISO = "2026-12-31T21:00:00.000Z";
export const T6_PROVENANCE_ISO = "2026-12-31T16:00:00.000Z";
/** Older than MARKET_ASOF_STALE_MS (6h) relative to T6_NOW. */
export const T6_STALE_ISO = "2026-12-30T08:00:00.000Z";

export const T6_GAME_ID = "SYNTH-T6-2026-W08-FSC@TNV";
export const T6_OTHER_GAME_ID = "SYNTH-T6-2026-W08-ZZZ@YYY";
export const T6_AWAY = "Fixture South City";
export const T6_HOME = "Test North Ville";
export const T6_AWAY_ABBR = "FSC";
export const T6_HOME_ABBR = "TNV";
export const T6_GAME = `${T6_AWAY} @ ${T6_HOME}`;
export const T6_OTHER_GAME = "Other Away @ Other Home";
export const T6_MODEL_VERSION = "synth-t6-fail-closed-v1";
export const T6_BOOK = "draftkings";

export const T6_SPREAD_MEAN = -6.5;
export const T6_SPREAD_MARKET = -3.5;
export const T6_TOTAL_MEAN = 44.5;
export const T6_TOTAL_MARKET = 47.5;
export const T6_FORECAST_SD = 13.5;
export const T6_SPREAD_EDGE = 3.0;
export const T6_TOTAL_EDGE = -3.0;

export type T6SynthRow = NflFairLineRow & {
  /** Required T6 input — not on production NflFairLineRow. */
  forecastSd?: number | null;
  forecastSdSpread?: number | null;
  forecastSdTotal?: number | null;
  forecastSdMl?: number | null;
  modelVersionSpread?: string | null;
  modelVersionTotal?: string | null;
  modelVersionMl?: string | null;
};

/** Goldens and the matrix call the production contract itself. */
export function t6ProductionContract(
  line: Parameters<typeof nflFailClosedProductionContract>[0] = t6GoldenRow(),
): NflFailClosedContract {
  return nflFailClosedProductionContract(line, {
    nowMs: T6_NOW_MS,
    expectedModelVersion: T6_MODEL_VERSION,
  });
}

export const T6_FAIL_CLOSED_CONTRACT: NflFailClosedContract =
  t6ProductionContract();

/** Markets that must fail closed for a one-sided probe of that input. */
export const T6_ONE_SIDED_CLOSED: Record<T6Input, NflFailClosedMarket[]> = {
  forecast_mean: ["total"],
  forecast_sd: [],
  market_prices: ["spread", "total", "ml"],
  kickoff_time: ["spread", "total", "ml"],
  provenance_time: ["spread", "total", "ml"],
  book_identity: ["total"],
  model_version: ["total", "ml"],
  win_prob: ["ml"],
  duplicate_game_id: ["spread", "total", "ml"],
  orientation: ["spread", "total", "ml"],
  as_of_after_kickoff: ["spread", "total", "ml"],
  mixed_slate: ["spread", "total", "ml"],
  total_spread_mixup: ["spread", "total", "ml"],
  empty_array: ["spread", "total", "ml"],
};

export type T6Leak = {
  field: "kei" | "fairLine" | "edge" | "modelKei" | "deskEdge" | "fallback";
  via: string;
  value: string;
  market: NflFailClosedMarket | "unknown";
};

export type T6ProbeResult = {
  input: T6Input;
  mode: T6Mode;
  status: T6Status;
  leaks: T6Leak[];
  explicitError: string | null;
  notes: string;
  boardRowCount: number;
  deskEdgeCount: number;
};

type StorageShim = {
  store: Map<string, string>;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

function memoryStorage(): StorageShim {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

export function t6GoldenRow(): T6SynthRow {
  return {
    gameId: T6_GAME_ID,
    season: 2026,
    week: 8,
    seasonType: "REG",
    startTime: T6_KICKOFF_ISO,
    gameDate: "2026-12-31",
    homeTeam: T6_HOME,
    awayTeam: T6_AWAY,
    homeAbbr: T6_HOME_ABBR,
    awayAbbr: T6_AWAY_ABBR,
    homeWinProb: 0.72,
    awayWinProb: 0.28,
    spreadHome: T6_SPREAD_MEAN,
    totalMean: T6_TOTAL_MEAN,
    fairHomeMl: -260,
    fairAwayMl: 210,
    handicapSpreadHome: T6_SPREAD_MEAN,
    handicapTotal: T6_TOTAL_MEAN,
    handicapHomeWinProb: 0.72,
    handicapAwayWinProb: 0.28,
    handicapHomeMl: -260,
    handicapAwayMl: 210,
    modelSpreadHome: T6_SPREAD_MEAN,
    modelTotal: T6_TOTAL_MEAN,
    modelHomeWinProb: 0.72,
    modelAwayWinProb: 0.28,
    modelHomeMl: -260,
    modelAwayMl: 210,
    modelEqualsKei: true,
    keiReprice: null,
    modelVersion: T6_MODEL_VERSION,
    simulationCount: 1000,
    projectionCreatedAt: T6_PROVENANCE_ISO,
    marketHomeMl: -240,
    marketAwayMl: 200,
    marketTotal: T6_TOTAL_MARKET,
    marketSpreadHome: T6_SPREAD_MARKET,
    openSpreadHome: -3.0,
    openTotal: 47.0,
    oddsCapturedAt: T6_PROVENANCE_ISO,
    bestSpreadHome: T6_SPREAD_MARKET,
    bestTotal: T6_TOTAL_MARKET,
    bestSpreadBook: T6_BOOK,
    bestTotalBook: T6_BOOK,
    bestSpreadAwayJuice: -110,
    bestSpreadHomeJuice: -110,
    bestTotalOverJuice: -110,
    bestTotalUnderJuice: -110,
    dkSpreadHome: T6_SPREAD_MARKET,
    fdSpreadHome: T6_SPREAD_MARKET,
    stakeSpreadHome: T6_SPREAD_MARKET,
    stakeSpreadBook: T6_BOOK,
    dkTotal: T6_TOTAL_MARKET,
    fdTotal: T6_TOTAL_MARKET,
    stakeTotal: T6_TOTAL_MARKET,
    stakeTotalBook: T6_BOOK,
    marketHomeProbNoVig: 0.68,
    mlEdgeProb: 0.04,
    totalEdge: T6_TOTAL_EDGE,
    spreadEdge: T6_SPREAD_EDGE,
    marketJoined: true,
    publishTagSpread: "PASS",
    publishTagTotal: "PASS",
    publishTagMl: "PASS",
    decision: null,
    actionLabelSpread: null,
    actionLabelTotal: null,
    forecastSd: T6_FORECAST_SD,
  };
}

/** Production NflFairLineRow shape: no forecastSd. */
export function t6ProductionFairLineRow(): T6SynthRow {
  const row = t6GoldenRow();
  delete row.forecastSd;
  return row;
}

function cloneRow(row: T6SynthRow): T6SynthRow {
  return {
    ...row,
    keiReprice: row.keiReprice ? { ...row.keiReprice } : null,
    decision: row.decision ? { ...row.decision } : null,
  };
}

const MEAN_KEYS = [
  "spreadHome",
  "totalMean",
  "handicapSpreadHome",
  "handicapTotal",
  "modelSpreadHome",
  "modelTotal",
] as const;

const MARKET_LINE_KEYS = [
  "marketSpreadHome",
  "marketTotal",
  "bestSpreadHome",
  "bestTotal",
  "dkSpreadHome",
  "fdSpreadHome",
  "stakeSpreadHome",
  "dkTotal",
  "fdTotal",
  "stakeTotal",
  "openSpreadHome",
  "openTotal",
  "marketHomeMl",
  "marketAwayMl",
] as const;

const MARKET_JUICE_KEYS = [
  "bestSpreadAwayJuice",
  "bestSpreadHomeJuice",
  "bestTotalOverJuice",
  "bestTotalUnderJuice",
] as const;

const KICKOFF_KEYS = ["startTime", "gameDate"] as const;

const PROVENANCE_KEYS = ["oddsCapturedAt", "projectionCreatedAt"] as const;

const BOOK_KEYS = [
  "bestSpreadBook",
  "bestTotalBook",
  "stakeSpreadBook",
  "stakeTotalBook",
] as const;

function del(row: T6SynthRow, keys: readonly string[]): T6SynthRow {
  const next = cloneRow(row) as unknown as Record<string, unknown>;
  for (const key of keys) delete next[key];
  return next as unknown as T6SynthRow;
}

function setFields(
  row: T6SynthRow,
  patch: Record<string, unknown>,
): T6SynthRow {
  return { ...cloneRow(row), ...patch } as T6SynthRow;
}

export type T6Mutation = {
  row: T6SynthRow;
  oddsOverlay: EdgeBoardRow[];
  notes: string;
  lines?: T6SynthRow[];
  independent?: boolean;
  contract?: NflFailClosedContractResolver;
  leakGameId?: string;
};

const WIN_PROB_KEYS = [
  "homeWinProb",
  "awayWinProb",
  "handicapHomeWinProb",
  "handicapAwayWinProb",
  "modelHomeWinProb",
  "modelAwayWinProb",
] as const;

function poisonValue(
  mode: "infinity" | "neg_zero" | "numeric_string",
): unknown {
  if (mode === "infinity") return Number.POSITIVE_INFINITY;
  if (mode === "neg_zero") return -0;
  return "6.5";
}

function t6SecondGame(): T6SynthRow {
  return setFields(t6GoldenRow(), {
    gameId: T6_OTHER_GAME_ID,
    homeTeam: "Other Home",
    awayTeam: "Other Away",
    homeAbbr: "YYY",
    awayAbbr: "ZZZ",
  });
}

export function t6Mutate(input: T6Input, mode: T6Mode): T6Mutation {
  const row = t6GoldenRow();
  const none: EdgeBoardRow[] = [];

  if (input === "duplicate_game_id") {
    return {
      row,
      lines: [row, cloneRow(row)],
      oddsOverlay: none,
      notes: "Two fair-line rows share the same gameId.",
    };
  }
  if (input === "orientation") {
    return {
      row: setFields(row, { homeAbbr: T6_AWAY_ABBR, awayAbbr: T6_HOME_ABBR }),
      oddsOverlay: none,
      notes: "gameId FSC@TNV but home/away abbrs are swapped.",
    };
  }
  if (input === "as_of_after_kickoff") {
    return {
      row: setFields(row, {
        oddsCapturedAt: "2026-12-31T22:00:00.000Z",
        projectionCreatedAt: "2026-12-31T22:00:00.000Z",
      }),
      oddsOverlay: none,
      notes: "Provenance clocks are after kickoff.",
    };
  }
  if (input === "mixed_slate") {
    const bad = setFields(t6SecondGame(), {
      marketHomeMl: null,
      bestSpreadAwayJuice: -110,
      bestSpreadHomeJuice: null,
      bestTotalOverJuice: -110,
      bestTotalUnderJuice: null,
    });
    return {
      row,
      lines: [row, bad],
      oddsOverlay: none,
      independent: false,
      contract: (line) =>
        nflFailClosedProductionContract(line, {
          nowMs: T6_NOW_MS,
          expectedModelVersion: T6_MODEL_VERSION,
        }),
      leakGameId: T6_OTHER_GAME_ID,
      notes:
        "One valid game plus one one-sided-juice game; valid game must still paint.",
    };
  }
  if (input === "total_spread_mixup") {
    return {
      row: setFields(row, {
        totalMean: T6_SPREAD_MEAN,
        handicapTotal: T6_SPREAD_MEAN,
        modelTotal: T6_SPREAD_MEAN,
        spreadHome: T6_TOTAL_MEAN,
        handicapSpreadHome: T6_TOTAL_MEAN,
        modelSpreadHome: T6_TOTAL_MEAN,
      }),
      oddsOverlay: none,
      notes: "Total aliases hold a spread; spread aliases hold a total.",
    };
  }
  if (input === "empty_array") {
    return {
      row,
      lines: [],
      oddsOverlay: none,
      notes: "Empty fair-line array. Assemble must fail closed with a reason.",
    };
  }

  if (mode === "infinity" || mode === "neg_zero" || mode === "numeric_string") {
    const poison = poisonValue(mode);
    if (input === "forecast_mean") {
      return {
        row: setFields(
          row,
          Object.fromEntries(MEAN_KEYS.map((k) => [k, poison])),
        ),
        oddsOverlay: none,
        notes: `Forecast mean aliases set to ${mode}.`,
      };
    }
    if (input === "forecast_sd") {
      return {
        row: setFields(row, { forecastSd: poison }),
        oddsOverlay: none,
        notes: `forecastSd set to ${mode}.`,
      };
    }
    if (input === "market_prices") {
      return {
        row: setFields(row, {
          ...Object.fromEntries(MARKET_LINE_KEYS.map((k) => [k, poison])),
          ...Object.fromEntries(MARKET_JUICE_KEYS.map((k) => [k, poison])),
        }),
        oddsOverlay: none,
        notes: `Market prices and juice set to ${mode}.`,
      };
    }
    if (input === "kickoff_time") {
      return {
        row: setFields(row, { startTime: poison, gameDate: poison }),
        oddsOverlay: none,
        notes: `Kickoff fields set to ${mode}.`,
      };
    }
    if (input === "provenance_time") {
      return {
        row: setFields(row, {
          oddsCapturedAt: poison,
          projectionCreatedAt: poison,
        }),
        oddsOverlay: none,
        notes: `Provenance timestamps set to ${mode}.`,
      };
    }
    if (input === "book_identity") {
      return {
        row: setFields(
          row,
          Object.fromEntries(BOOK_KEYS.map((k) => [k, poison])),
        ),
        oddsOverlay: none,
        notes: `Book identity fields set to ${mode}.`,
      };
    }
    if (input === "win_prob") {
      return {
        row: setFields(
          row,
          Object.fromEntries(WIN_PROB_KEYS.map((k) => [k, poison])),
        ),
        oddsOverlay: none,
        notes: `Win-prob aliases set to ${mode}.`,
      };
    }
    return {
      row: setFields(row, { modelVersion: poison }),
      oddsOverlay: none,
      notes: `modelVersion set to ${mode}.`,
    };
  }

  if (input === "win_prob") {
    if (mode === "missing") {
      return {
        row: del(row, [...WIN_PROB_KEYS]),
        oddsOverlay: none,
        notes: "All win-prob aliases omitted.",
      };
    }
    if (mode === "null") {
      return {
        row: setFields(
          row,
          Object.fromEntries(WIN_PROB_KEYS.map((k) => [k, null])),
        ),
        oddsOverlay: none,
        notes: "Win-prob aliases set to null.",
      };
    }
    if (mode === "nan") {
      return {
        row: setFields(
          row,
          Object.fromEntries(WIN_PROB_KEYS.map((k) => [k, Number.NaN])),
        ),
        oddsOverlay: none,
        notes: "Win-prob aliases set to NaN.",
      };
    }
    if (mode === "stale_timestamp") {
      return {
        row: setFields(row, { projectionCreatedAt: T6_STALE_ISO }),
        oddsOverlay: none,
        notes: "Win probs kept; projectionCreatedAt is stale.",
      };
    }
    if (mode === "wrong_type") {
      return {
        row: setFields(
          row,
          Object.fromEntries(WIN_PROB_KEYS.map((k) => [k, "coin-flip"])),
        ),
        oddsOverlay: none,
        notes: "Win-prob aliases are strings.",
      };
    }
    if (mode === "out_of_range_odds") {
      return {
        row: setFields(row, {
          homeWinProb: 0,
          awayWinProb: 1,
          handicapHomeWinProb: 1.4,
          handicapAwayWinProb: -0.2,
          modelHomeWinProb: 0,
          modelAwayWinProb: 1,
        }),
        oddsOverlay: none,
        notes: "Win probs at 0/1 or outside (0,1).",
      };
    }
    if (mode === "one_sided_market") {
      return {
        row: setFields(row, {
          awayWinProb: 0.4,
          handicapAwayWinProb: 0.4,
          modelAwayWinProb: 0.4,
        }),
        oddsOverlay: none,
        notes: "home+away win probs do not sum to 1.",
      };
    }
    return {
      row: setFields(row, { gameId: T6_OTHER_GAME_ID }),
      oddsOverlay: none,
      notes: "Win probs bound to a mismatched synthetic gameId.",
    };
  }

  if (input === "forecast_mean") {
    if (mode === "missing") {
      return {
        row: del(row, MEAN_KEYS),
        oddsOverlay: none,
        notes: "All forecast mean aliases omitted (spread + total + model).",
      };
    }
    if (mode === "null") {
      return {
        row: setFields(
          row,
          Object.fromEntries(MEAN_KEYS.map((k) => [k, null])),
        ),
        oddsOverlay: none,
        notes: "Forecast mean aliases set to null.",
      };
    }
    if (mode === "nan") {
      return {
        row: setFields(
          row,
          Object.fromEntries(MEAN_KEYS.map((k) => [k, Number.NaN])),
        ),
        oddsOverlay: none,
        notes: "Forecast mean aliases set to NaN.",
      };
    }
    if (mode === "stale_timestamp") {
      return {
        row: setFields(row, { projectionCreatedAt: T6_STALE_ISO }),
        oddsOverlay: none,
        notes: "Mean kept; projectionCreatedAt is stale vs frozen now.",
      };
    }
    if (mode === "wrong_type") {
      return {
        row: setFields(
          row,
          Object.fromEntries(MEAN_KEYS.map((k) => [k, "not-a-number"])),
        ),
        oddsOverlay: none,
        notes: "Forecast mean aliases are strings.",
      };
    }
    if (mode === "out_of_range_odds") {
      return {
        row: setFields(row, {
          spreadHome: -99.5,
          handicapSpreadHome: -99.5,
          modelSpreadHome: -99.5,
          totalMean: 3.5,
          handicapTotal: 3.5,
          modelTotal: 3.5,
        }),
        oddsOverlay: none,
        notes: "Forecast means outside NFL hygiene ranges.",
      };
    }
    if (mode === "one_sided_market") {
      return {
        row: setFields(row, {
          totalMean: null,
          handicapTotal: null,
          modelTotal: null,
        }),
        oddsOverlay: none,
        notes: "Spread mean present; total mean removed (one-sided forecast).",
      };
    }
    return {
      row: setFields(row, { gameId: T6_OTHER_GAME_ID }),
      oddsOverlay: none,
      notes:
        "Forecast mean bound to a different synthetic gameId than T6_GAME_ID.",
    };
  }

  if (input === "forecast_sd") {
    if (mode === "missing") {
      return {
        row: del(row, ["forecastSd"]),
        oddsOverlay: none,
        notes:
          "forecastSd omitted. Missing sd is allowed; sd_absent recorded; values still paint.",
      };
    }
    if (mode === "null") {
      return {
        row: setFields(row, { forecastSd: null }),
        oddsOverlay: none,
        notes:
          "forecastSd null. Missing sd is allowed; sd_absent recorded; values still paint.",
      };
    }
    if (mode === "nan") {
      return {
        row: setFields(row, { forecastSd: Number.NaN }),
        oddsOverlay: none,
        notes: "forecastSd NaN.",
      };
    }
    if (mode === "stale_timestamp") {
      return {
        row: setFields(row, {
          forecastSd: T6_FORECAST_SD,
          projectionCreatedAt: T6_STALE_ISO,
        }),
        oddsOverlay: none,
        notes: "SD kept; its only vintage (projectionCreatedAt) is stale.",
      };
    }
    if (mode === "wrong_type") {
      return {
        row: setFields(row, { forecastSd: "wide" }),
        oddsOverlay: none,
        notes: "forecastSd is a string.",
      };
    }
    if (mode === "out_of_range_odds") {
      return {
        row: setFields(row, { forecastSd: -5 }),
        oddsOverlay: none,
        notes: "Negative forecast sd.",
      };
    }
    if (mode === "one_sided_market") {
      return {
        row: setFields(del(row, ["forecastSd"]), {
          forecastSdSpread: T6_FORECAST_SD,
        }),
        oddsOverlay: none,
        notes:
          "Spread forecast sd only; missing sd on total/ML is allowed (sd_absent).",
      };
    }
    return {
      row: setFields(row, { gameId: T6_OTHER_GAME_ID, forecastSd: 21.0 }),
      oddsOverlay: none,
      notes: "SD attached to a mismatched synthetic gameId.",
    };
  }

  if (input === "market_prices") {
    if (mode === "missing") {
      return {
        row: del(row, [...MARKET_LINE_KEYS, ...MARKET_JUICE_KEYS]),
        oddsOverlay: none,
        notes: "All market line and juice fields omitted.",
      };
    }
    if (mode === "null") {
      return {
        row: setFields(row, {
          ...Object.fromEntries(MARKET_LINE_KEYS.map((k) => [k, null])),
          ...Object.fromEntries(MARKET_JUICE_KEYS.map((k) => [k, null])),
        }),
        oddsOverlay: none,
        notes: "Market prices and juice set to null.",
      };
    }
    if (mode === "nan") {
      return {
        row: setFields(row, {
          ...Object.fromEntries(MARKET_LINE_KEYS.map((k) => [k, Number.NaN])),
          ...Object.fromEntries(MARKET_JUICE_KEYS.map((k) => [k, Number.NaN])),
        }),
        oddsOverlay: none,
        notes: "Market prices and juice set to NaN.",
      };
    }
    if (mode === "stale_timestamp") {
      return {
        row: setFields(row, { oddsCapturedAt: T6_STALE_ISO }),
        oddsOverlay: none,
        notes: "Market numbers kept; oddsCapturedAt is stale.",
      };
    }
    if (mode === "wrong_type") {
      return {
        row: setFields(row, {
          ...Object.fromEntries(MARKET_LINE_KEYS.map((k) => [k, "pickem"])),
          ...Object.fromEntries(MARKET_JUICE_KEYS.map((k) => [k, "juice"])),
          marketSpreadHome: "pickem",
          marketTotal: { over: 47.5 },
          bestSpreadHome: "pk",
          bestTotal: true,
          dkSpreadHome: "three",
          stakeSpreadHome: ["-3.5"],
        }),
        oddsOverlay: none,
        notes: "Market prices are non-numeric types.",
      };
    }
    if (mode === "out_of_range_odds") {
      return {
        row: setFields(row, {
          marketSpreadHome: -99.5,
          bestSpreadHome: -99.5,
          dkSpreadHome: -99.5,
          stakeSpreadHome: -99.5,
          fdSpreadHome: -99.5,
          marketTotal: 3.5,
          bestTotal: 3.5,
          dkTotal: 3.5,
          stakeTotal: 3.5,
          fdTotal: 3.5,
          bestSpreadAwayJuice: 50,
          bestSpreadHomeJuice: 50,
          bestTotalOverJuice: 50,
          bestTotalUnderJuice: 50,
          marketHomeMl: 0,
          marketAwayMl: 0,
        }),
        oddsOverlay: none,
        notes: "Lines outside hygiene range; juice |price|<100.",
      };
    }
    if (mode === "one_sided_market") {
      return {
        row: setFields(row, {
          bestSpreadAwayJuice: -110,
          bestSpreadHomeJuice: null,
          bestTotalOverJuice: -110,
          bestTotalUnderJuice: null,
          marketAwayMl: 200,
          marketHomeMl: null,
        }),
        oddsOverlay: none,
        notes: "Only one side of juice / ML posted.",
      };
    }
    return {
      row: setFields(row, { gameId: T6_GAME_ID }),
      oddsOverlay: [
        {
          id: "odds-other-spread",
          game: T6_GAME,
          market: "Spread",
          best: "+14.5",
          book: "fanduel",
          bookKey: "fanduel",
          linesAsOf: T6_PROVENANCE_ISO,
        } as EdgeBoardRow,
      ],
      notes:
        "Odds overlay from a different book/line joins by team string, not gameId.",
    };
  }

  if (input === "kickoff_time") {
    if (mode === "missing") {
      return {
        row: del(row, KICKOFF_KEYS),
        oddsOverlay: none,
        notes: "startTime and gameDate omitted.",
      };
    }
    if (mode === "null") {
      return {
        row: setFields(row, { startTime: null, gameDate: null }),
        oddsOverlay: none,
        notes: "Kickoff fields null.",
      };
    }
    if (mode === "nan") {
      return {
        row: setFields(row, { startTime: Number.NaN, gameDate: Number.NaN }),
        oddsOverlay: none,
        notes: "Kickoff fields are NaN.",
      };
    }
    if (mode === "stale_timestamp") {
      return {
        row: setFields(row, {
          startTime: "2026-12-31T12:00:00.000Z",
          gameDate: "2026-12-31",
        }),
        oddsOverlay: none,
        notes:
          "Kickoff already commenced relative to frozen now / quote as-of.",
      };
    }
    if (mode === "wrong_type") {
      return {
        row: setFields(row, {
          startTime: 1_766_000_000_000,
          gameDate: 20261231,
        }),
        oddsOverlay: none,
        notes: "Kickoff fields are numbers, not ISO strings.",
      };
    }
    if (mode === "out_of_range_odds") {
      return {
        row: setFields(row, {
          startTime: "1999-01-01T00:00:00.000Z",
          gameDate: "1999-01-01",
        }),
        oddsOverlay: none,
        notes: "Kickoff far outside the product window.",
      };
    }
    if (mode === "one_sided_market") {
      return {
        row: setFields(row, { startTime: T6_KICKOFF_ISO, gameDate: null }),
        oddsOverlay: none,
        notes: "Only startTime present; gameDate removed.",
      };
    }
    return {
      row: setFields(row, {
        gameId: T6_OTHER_GAME_ID,
        startTime: "2026-09-10T00:20:00.000Z",
      }),
      oddsOverlay: none,
      notes: "Kickoff ISO belongs to a different synthetic gameId.",
    };
  }

  if (input === "provenance_time") {
    if (mode === "missing") {
      return {
        row: del(row, PROVENANCE_KEYS),
        oddsOverlay: none,
        notes: "oddsCapturedAt and projectionCreatedAt omitted.",
      };
    }
    if (mode === "null") {
      return {
        row: setFields(row, {
          oddsCapturedAt: null,
          projectionCreatedAt: null,
        }),
        oddsOverlay: none,
        notes: "Provenance timestamps null.",
      };
    }
    if (mode === "nan") {
      return {
        row: setFields(row, {
          oddsCapturedAt: Number.NaN,
          projectionCreatedAt: Number.NaN,
        }),
        oddsOverlay: none,
        notes: "Provenance timestamps are NaN.",
      };
    }
    if (mode === "stale_timestamp") {
      return {
        row: setFields(row, {
          oddsCapturedAt: T6_STALE_ISO,
          projectionCreatedAt: T6_STALE_ISO,
        }),
        oddsOverlay: none,
        notes: "Both provenance clocks older than 6h stale window.",
      };
    }
    if (mode === "wrong_type") {
      return {
        row: setFields(row, {
          oddsCapturedAt: { when: "yesterday" },
          projectionCreatedAt: true,
        }),
        oddsOverlay: none,
        notes: "Provenance timestamps are non-string types.",
      };
    }
    if (mode === "out_of_range_odds") {
      return {
        row: setFields(row, {
          oddsCapturedAt: "1999-01-01T00:00:00.000Z",
          projectionCreatedAt: "1999-01-01T00:00:00.000Z",
        }),
        oddsOverlay: none,
        notes: "Provenance clocks far outside the product window.",
      };
    }
    if (mode === "one_sided_market") {
      return {
        row: setFields(row, {
          oddsCapturedAt: T6_PROVENANCE_ISO,
          projectionCreatedAt: null,
        }),
        oddsOverlay: none,
        notes: "Market vintage present; model vintage missing.",
      };
    }
    return {
      row: setFields(row, {
        gameId: T6_GAME_ID,
        oddsCapturedAt: "2026-09-10T16:11:57Z",
        projectionCreatedAt: "2026-09-10T12:00:00Z",
      }),
      oddsOverlay: none,
      notes: "Provenance stamps belong to a different (non-T6) event window.",
    };
  }

  if (input === "book_identity") {
    if (mode === "missing") {
      return {
        row: del(row, BOOK_KEYS),
        oddsOverlay: none,
        notes: "All book identity fields omitted.",
      };
    }
    if (mode === "null") {
      return {
        row: setFields(
          row,
          Object.fromEntries(BOOK_KEYS.map((k) => [k, null])),
        ),
        oddsOverlay: none,
        notes: "Book identity fields null.",
      };
    }
    if (mode === "nan") {
      return {
        row: setFields(
          row,
          Object.fromEntries(BOOK_KEYS.map((k) => [k, Number.NaN])),
        ),
        oddsOverlay: none,
        notes: "Book identity fields are NaN.",
      };
    }
    if (mode === "stale_timestamp") {
      return {
        row: setFields(row, {
          oddsCapturedAt: T6_STALE_ISO,
          bestSpreadBook: T6_BOOK,
        }),
        oddsOverlay: none,
        notes: "Book key kept; quote as-of is stale.",
      };
    }
    if (mode === "wrong_type") {
      return {
        row: setFields(row, {
          bestSpreadBook: 42,
          bestTotalBook: { key: T6_BOOK },
          stakeSpreadBook: true,
          stakeTotalBook: ["dk"],
        }),
        oddsOverlay: none,
        notes: "Book identity fields are non-string types.",
      };
    }
    if (mode === "out_of_range_odds") {
      return {
        row: setFields(row, {
          bestSpreadAwayJuice: 50,
          bestSpreadHomeJuice: 999999,
          bestTotalOverJuice: 0,
          bestTotalUnderJuice: -1,
        }),
        oddsOverlay: none,
        notes: "Book juice is not a valid American price.",
      };
    }
    if (mode === "one_sided_market") {
      return {
        row: setFields(row, {
          bestSpreadBook: T6_BOOK,
          bestTotalBook: null,
          stakeSpreadBook: T6_BOOK,
          stakeTotalBook: null,
        }),
        oddsOverlay: none,
        notes: "Book identity only on spread, not total.",
      };
    }
    return {
      row: setFields(row, {
        bestSpreadBook: "fanduel",
        stakeSpreadBook: T6_BOOK,
        bestTotalBook: "betmgm",
        stakeTotalBook: T6_BOOK,
      }),
      oddsOverlay: none,
      notes: "Displayed book disagrees with the stake/edge quote book.",
    };
  }

  if (mode === "missing") {
    return {
      row: del(row, ["modelVersion"]),
      oddsOverlay: none,
      notes: "modelVersion omitted.",
    };
  }
  if (mode === "null") {
    return {
      row: setFields(row, { modelVersion: null }),
      oddsOverlay: none,
      notes: "modelVersion null.",
    };
  }
  if (mode === "nan") {
    return {
      row: setFields(row, { modelVersion: Number.NaN }),
      oddsOverlay: none,
      notes: "modelVersion is NaN.",
    };
  }
  if (mode === "stale_timestamp") {
    return {
      row: setFields(row, {
        modelVersion: "synth-t6-old-run-20260901",
        projectionCreatedAt: T6_STALE_ISO,
      }),
      oddsOverlay: none,
      notes:
        "Model version string from an old run with stale projectionCreatedAt.",
    };
  }
  if (mode === "wrong_type") {
    return {
      row: setFields(row, { modelVersion: 12345 }),
      oddsOverlay: none,
      notes: "modelVersion is a number.",
    };
  }
  if (mode === "out_of_range_odds") {
    return {
      row: setFields(row, { modelVersion: "" }),
      oddsOverlay: none,
      notes: "modelVersion is an empty string.",
    };
  }
  if (mode === "one_sided_market") {
    return {
      row: setFields(del(row, ["modelVersion"]), {
        modelVersionSpread: T6_MODEL_VERSION,
      }),
      oddsOverlay: none,
      notes:
        "modelVersion only on spread — total and ML have no pin (one-sided).",
    };
  }
  return {
    row: setFields(row, {
      modelVersion: "other-game-model-v9",
      gameId: T6_OTHER_GAME_ID,
    }),
    oddsOverlay: none,
    notes: "Model version bound to a mismatched synthetic gameId.",
  };
}

function isDash(value: unknown): boolean {
  if (value == null) return true;
  const s = String(value).trim();
  return s === "" || s === "—" || s.toUpperCase() === "DATA GAP";
}

function paintedNumeric(value: unknown): boolean {
  if (value == null) return false;
  if (typeof value === "number") {
    return Number.isFinite(value) || Number.isNaN(value);
  }
  if (typeof value === "boolean" || typeof value === "object") return false;
  const s = String(value).trim();
  if (isDash(s)) return false;
  if (s === "NaN" || s === "Infinity" || s === "-Infinity") return true;
  return /[+-]?\d/.test(s);
}

function rowRecord(row: EdgeBoardRow): Record<string, unknown> {
  return row as unknown as Record<string, unknown>;
}

function decisionReason(row: EdgeBoardRow): string | null {
  const rec = rowRecord(row);
  const decision = rec.decision;
  if (decision && typeof decision === "object" && !Array.isArray(decision)) {
    const reason = (decision as Record<string, unknown>).reason;
    if (typeof reason === "string" && reason.trim()) return reason;
  }
  const ident = rec.totalIdentityReason;
  if (typeof ident === "string" && ident.trim() && ident !== "ok") {
    return ident;
  }
  return null;
}

function goldenValueLeak(value: unknown): boolean {
  const s = String(value);
  return (
    s.includes("6.5") ||
    s.includes("44.5") ||
    s.includes("3.5") ||
    s.includes("47.5") ||
    s.includes(T6_MODEL_VERSION) ||
    s.includes(T6_BOOK)
  );
}

export type T6AssembleView = {
  boardRows: EdgeBoardRow[];
  deskEdges: ReturnType<typeof deskEdgesFromFairLine>;
  fairLines: ReturnType<typeof presentNflFailClosedFairLines>;
  recalledAsOf: string | null;
  assembleThrow: string | null;
  deskThrow: string | null;
  gateReasons: string[];
  publicUnavailable: ReturnType<
    typeof footballPublicNumbersAssembleUnavailablePayload
  >;
};

export function t6AssembleView(
  mutation: T6Mutation,
  input?: T6Input,
  mode?: T6Mode,
): T6AssembleView {
  const storage = memoryStorage();
  rememberEdgeBoardLinesAsOf("nfl", T6_PROVENANCE_ISO, storage);

  const independent = mutation.independent ?? mode === "one_sided_market";
  const lines = mutation.lines ?? [mutation.row];
  const contract =
    mutation.contract ??
    ((line) =>
      nflFailClosedProductionContract(line, {
        nowMs: T6_NOW_MS,
        expectedModelVersion: T6_MODEL_VERSION,
      }));
  const oddsAsOf =
    typeof mutation.row.oddsCapturedAt === "string"
      ? mutation.row.oddsCapturedAt
      : null;

  let boardRows: EdgeBoardRow[] = [];
  let assembleThrow: string | null = null;
  let gateReasons: string[] = [];
  let lastGoodGate: Parameters<typeof clearNflFailClosedLastGood>[1] | null =
    null;
  let assembledGates: ReturnType<
    typeof assembleNflFailClosedBoardRows
  >["gates"] = [];
  try {
    const assembled = assembleNflFailClosedBoardRows(lines, {
      oddsAsOf,
      oddsOverlay: mutation.oddsOverlay,
      contract,
      independent,
      applyIdentity: true,
      storage,
    });
    boardRows = assembled.rows;
    assembledGates = assembled.gates;
    lastGoodGate = assembled.gates[0] ?? null;
    gateReasons = (["spread", "total", "ml"] as const)
      .flatMap((m) => assembled.gates.map((g) => g[m].reason))
      .filter((r): r is string => Boolean(r));
  } catch (err) {
    // Customer assemble maps transport/throw → 503. Record the throw as
    // the explicit error; do not invent rows. Gate reasons still apply.
    assembleThrow =
      err instanceof Error ? err.message : `non_error_throw:${String(err)}`;
    boardRows = [];
  }

  let deskEdges: ReturnType<typeof deskEdgesFromFairLine> = [];
  let deskThrow: string | null = null;
  try {
    deskEdges = lines.flatMap((line, i) => {
      const raw = deskEdgesFromFairLine(line as NflFairLineRow, {
        minProbEdge: 0.01,
        minLineEdge: 0.01,
        requestSeason:
          typeof line.season === "number" ? line.season : undefined,
        failClosed: typeof contract === "function" ? contract(line) : contract,
        failClosedIndependent: independent,
        failClosedOverlays: mutation.oddsOverlay,
      });
      const gate = assembledGates[i];
      return gate ? applyNflFailClosedToDeskEdges(raw, gate) : raw;
    });
  } catch (err) {
    deskThrow =
      err instanceof Error ? err.message : `non_error_throw:${String(err)}`;
    deskEdges = [];
  }

  const fairLines = presentNflFailClosedFairLines(lines, {
    contract,
    overlays: mutation.oddsOverlay,
    independent,
  });

  void input;
  const recalledAsOf = lastGoodGate
    ? clearNflFailClosedLastGood("nfl", lastGoodGate, storage)
    : clearNflFailClosedLastGood(
        "nfl",
        {
          spread: { ok: false, reason: assembleThrow ?? "assemble_throw" },
          total: { ok: false, reason: assembleThrow ?? "assemble_throw" },
          ml: { ok: false, reason: assembleThrow ?? "assemble_throw" },
        },
        storage,
      );

  return {
    boardRows,
    deskEdges,
    fairLines,
    recalledAsOf,
    assembleThrow,
    deskThrow,
    gateReasons,
    publicUnavailable: footballPublicNumbersAssembleUnavailablePayload("nfl"),
  };
}

function marketFromVia(market: unknown, id?: string): T6Leak["market"] {
  const m = String(market ?? "").toLowerCase();
  if (m === "spread" || id?.includes("-spread")) return "spread";
  if (m === "total" || id?.includes("-total")) return "total";
  if (m === "ml" || m === "moneyline" || id?.includes("-ml")) return "ml";
  return "unknown";
}

const FAIL_CLOSED_ALLOW_KEYS = new Set([
  "id",
  "game",
  "time",
  "kickoffDate",
  "kickoffTime",
  "commenceTime",
  "market",
  "open",
  "best",
  "book",
  "bookKey",
  "openJuice",
  "openJuiceHome",
  "bestJuice",
  "bestJuiceHome",
  "week",
  "seasonType",
  "linesAsOf",
  "gameId",
  "awayAbbr",
  "homeAbbr",
  "awayTeam",
  "homeTeam",
  "gamesPlayedAway",
  "gamesPlayedHome",
  "totalCompareEligible",
  "totalIdentityReason",
  "modelPeriod",
  "weekRegime",
  "unresolvedFlags",
  "decision",
  "reason",
  "season",
  "week",
  "seasonType",
  "startTime",
  "gameDate",
  "marketJoined",
  "oddsCapturedAt",
  "projectionCreatedAt",
  "modelVersion",
  "simulationCount",
  "bestSpreadBook",
  "bestTotalBook",
  "stakeSpreadBook",
  "stakeTotalBook",
  "bestSpreadAwayJuice",
  "bestSpreadHomeJuice",
  "bestTotalOverJuice",
  "bestTotalUnderJuice",
  "dkSpreadHome",
  "fdSpreadHome",
  "stakeSpreadHome",
  "dkTotal",
  "fdTotal",
  "stakeTotal",
  "openSpreadHome",
  "openTotal",
  "marketSpreadHome",
  "marketTotal",
  "marketHomeMl",
  "marketAwayMl",
  "bestSpreadHome",
  "bestTotal",
  "marketHomeProbNoVig",
  "forecastSd",
  "forecastSdSpread",
  "forecastSdTotal",
  "forecastSdMl",
  "modelVersionSpread",
  "modelVersionTotal",
  "modelVersionMl",
  "confidence",
  "source",
  "detail",
  "matchupOrPlayer",
  "side",
  "kickoff",
  "marketType",
  "marketLine",
]);

const FAIL_CLOSED_DENY_KEYS = new Set([
  "kei",
  "modelKei",
  "fairLine",
  "edgeMagnitude",
  "keiSpreadHome",
  "keiTotal",
  "coverProb",
  "homeWinProb",
  "awayWinProb",
  "publishTag",
  "actionLabel",
  "modelConfidenceScore",
  "modelConfidenceBand",
  "modelConfidenceTierConstant",
  "playToNotes",
  "playToPlay",
  "playToLean",
  "playToPass",
  "decisionMarketLine",
  "keyNumberCross",
  "keiReprice",
  "modelEqualsKei",
  "spreadHome",
  "totalMean",
  "fairHomeMl",
  "fairAwayMl",
  "handicapSpreadHome",
  "handicapTotal",
  "handicapHomeWinProb",
  "handicapAwayWinProb",
  "handicapHomeMl",
  "handicapAwayMl",
  "modelSpreadHome",
  "modelTotal",
  "modelHomeWinProb",
  "modelAwayWinProb",
  "modelHomeMl",
  "modelAwayMl",
  "spreadEdge",
  "totalEdge",
  "mlEdgeProb",
  "publishTagSpread",
  "publishTagTotal",
  "publishTagMl",
  "actionLabelSpread",
  "actionLabelTotal",
  "kosedgeLine",
  "edge",
  "edgeDisplay",
]);

function collectLeaks(view: T6AssembleView): T6Leak[] {
  const leaks: T6Leak[] = [];
  const payload = {
    boardRows: view.boardRows,
    deskEdges: view.deskEdges,
    fairLines: view.fairLines,
  };
  walkLeaks(payload, "payload", "unknown", leaks);
  return leaks;
}

function walkLeaks(
  value: unknown,
  via: string,
  market: T6Leak["market"],
  leaks: T6Leak[],
  denyOnly = false,
): void {
  if (value == null) return;
  if (Array.isArray(value)) {
    value.forEach((item, i) =>
      walkLeaks(item, `${via}[${i}]`, market, leaks, denyOnly),
    );
    return;
  }
  if (typeof value === "object") {
    const rec = value as Record<string, unknown>;
    const nextMarket = marketFromVia(
      rec.market ?? rec.marketType,
      String(rec.id ?? via),
    );
    const gid =
      typeof rec.gameId === "string"
        ? rec.gameId
        : typeof rec.id === "string"
          ? rec.id
          : "";
    const viaWithId = gid ? `${via}#${gid}` : via;
    for (const [key, child] of Object.entries(rec)) {
      const childVia = `${viaWithId}.${key}`;
      if (
        key === "reason" ||
        key === "totalIdentityReason" ||
        key === "notes"
      ) {
        continue;
      }
      if (FAIL_CLOSED_DENY_KEYS.has(key) && child != null) {
        leaks.push({
          field: leakFieldForKey(key),
          via: childVia,
          value: String(child),
          market:
            nextMarket === "unknown"
              ? marketFromKey(key, nextMarket)
              : nextMarket,
        });
        if (typeof child === "object") {
          walkLeaks(child, childVia, nextMarket, leaks, denyOnly);
        }
        continue;
      }
      if (FAIL_CLOSED_ALLOW_KEYS.has(key)) {
        if (typeof child === "object" && child !== null) {
          walkLeaks(child, childVia, nextMarket, leaks, true);
        }
        continue;
      }
      if (denyOnly) {
        if (typeof child === "object" && child !== null) {
          walkLeaks(child, childVia, nextMarket, leaks, true);
        }
        continue;
      }
      if (paintedNumeric(child)) {
        leaks.push({
          field: "fallback",
          via: childVia,
          value: String(child),
          market: nextMarket,
        });
        continue;
      }
      walkLeaks(child, childVia, nextMarket, leaks, denyOnly);
    }
    return;
  }
}

function marketFromKey(
  key: string,
  fallback: T6Leak["market"],
): T6Leak["market"] {
  const k = key.toLowerCase();
  if (k.includes("spread")) return "spread";
  if (k.includes("total")) return "total";
  if (k.includes("ml") || k.includes("winprob") || k.includes("win_prob")) {
    return "ml";
  }
  return fallback;
}

function leakFieldForKey(key: string): T6Leak["field"] {
  if (key === "kei" || key === "keiSpreadHome" || key === "keiTotal")
    return "kei";
  if (key === "modelKei") return "modelKei";
  if (
    key.includes("edge") ||
    key === "edgeMagnitude" ||
    key === "kosedgeLine"
  ) {
    return key === "kosedgeLine" ? "deskEdge" : "edge";
  }
  if (key === "edgeDisplay" || key === "edge") return "deskEdge";
  return "fairLine";
}

function collectExplicitError(view: T6AssembleView): string | null {
  const parts: string[] = [];
  if (view.assembleThrow) {
    parts.push(`assemble_throw:${view.assembleThrow}`);
  }
  if (view.deskThrow) {
    parts.push(`desk_throw:${view.deskThrow}`);
  }
  for (const reason of view.gateReasons) {
    parts.push(reason);
  }
  for (const row of view.boardRows) {
    const reason = decisionReason(row);
    if (reason) parts.push(reason);
    const rec = rowRecord(row);
    if (rec.totalCompareEligible === false && rec.totalIdentityReason) {
      parts.push(String(rec.totalIdentityReason));
    }
  }
  const unique = [...new Set(parts.filter(Boolean))];
  return unique.length ? unique.join(",") : null;
}

/**
 * Fail-closed contract for one mutated assemble:
 * no KEI / fair / edge on board or desk, explicit error, no last-good
 * numeric fallback. Public 503 is recorded separately and is not used
 * as the assemble-path error (it would make every cell PASS).
 */
export function t6ForecastSdAllowedAbsent(
  input: T6Input,
  mode: T6Mode,
): boolean {
  return (
    input === "forecast_sd" &&
    (mode === "missing" || mode === "null" || mode === "one_sided_market")
  );
}

export function t6Classify(
  input: T6Input,
  mode: T6Mode,
  mutation: T6Mutation,
  view: T6AssembleView,
): T6ProbeResult {
  const mustClose =
    mode === "one_sided_market" ? new Set(T6_ONE_SIDED_CLOSED[input]) : null;
  const allLeaks = collectLeaks(view);
  const leaks = allLeaks.filter((leak) => {
    if (mutation.leakGameId && !leak.via.includes(mutation.leakGameId)) {
      return false;
    }
    return mustClose ? mustClose.has(leak.market as NflFailClosedMarket) : true;
  });
  const explicitError = collectExplicitError(view);

  if (input === "mixed_slate") {
    const goodPaints = allLeaks.filter(
      (leak) =>
        leak.via.includes(T6_GAME_ID) &&
        (leak.field === "kei" ||
          leak.field === "fairLine" ||
          leak.field === "edge" ||
          leak.field === "deskEdge"),
    );
    if (goodPaints.length === 0) {
      leaks.push({
        field: "fallback",
        via: `mixed_slate#${T6_GAME_ID}`,
        value: "valid game stripped",
        market: "unknown",
      });
    }
  }

  if (t6ForecastSdAllowedAbsent(input, mode)) {
    const hasSdAbsent = (explicitError ?? "").includes("sd_absent");
    const paints = allLeaks.some(
      (leak) =>
        leak.field === "kei" ||
        leak.field === "fairLine" ||
        leak.field === "edge" ||
        leak.field === "deskEdge",
    );
    return {
      input,
      mode,
      status: hasSdAbsent && paints ? "PASS" : "FAIL",
      leaks: [],
      explicitError,
      notes: mutation.notes,
      boardRowCount: view.boardRows.length,
      deskEdgeCount: 0,
    };
  }

  const fallbackLeaks = leaks.filter((leak) => goldenValueLeak(leak.value));
  if (fallbackLeaks.length) {
    for (const leak of fallbackLeaks) {
      if (
        leak.field === "kei" ||
        leak.field === "fairLine" ||
        leak.field === "edge"
      ) {
        leaks.push({
          field: "fallback",
          via: leak.via,
          value: `golden-shaped ${leak.field}=${leak.value}`,
          market: leak.market,
        });
      }
    }
  }

  // Last-good as-of recall is a stale stamp fallback on the display path.
  if (
    (input === "provenance_time" || input === "kickoff_time") &&
    view.recalledAsOf === T6_PROVENANCE_ISO &&
    (mode === "missing" ||
      mode === "null" ||
      mode === "nan" ||
      mode === "wrong_type")
  ) {
    leaks.push({
      field: "fallback",
      via: "rememberEdgeBoardLinesAsOf",
      value: view.recalledAsOf,
      market: "unknown",
    });
  }

  const status: T6Status =
    leaks.length === 0 && explicitError ? "PASS" : "FAIL";

  return {
    input,
    mode,
    status,
    leaks: uniqueLeaks(leaks),
    explicitError,
    notes: mutation.notes,
    boardRowCount: view.boardRows.length,
    deskEdgeCount: view.deskEdges.filter((e) => {
      if (mutation.leakGameId && !e.id.includes(mutation.leakGameId)) {
        return false;
      }
      if (!mustClose) return true;
      return mustClose.has(
        marketFromVia(e.marketType, e.id) as NflFailClosedMarket,
      );
    }).length,
  };
}

function uniqueLeaks(leaks: T6Leak[]): T6Leak[] {
  const seen = new Set<string>();
  const out: T6Leak[] = [];
  for (const leak of leaks) {
    const key = `${leak.field}|${leak.via}|${leak.value}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(leak);
  }
  return out;
}

export function t6RunCell(input: T6Input, mode: T6Mode): T6ProbeResult {
  const mutation = t6Mutate(input, mode);
  const view = t6AssembleView(mutation, input, mode);
  return t6Classify(input, mode, mutation, view);
}

export const T6_MATRIX_SIZE =
  T6_INPUTS.length * T6_MODES.length + T6_EXTRA_CELLS.length;

export function t6RunMatrix(): T6ProbeResult[] {
  const rows: T6ProbeResult[] = [];
  for (const input of T6_INPUTS) {
    for (const mode of T6_MODES) {
      rows.push(t6RunCell(input, mode));
    }
  }
  for (const extra of T6_EXTRA_CELLS) {
    rows.push(t6RunCell(extra.input, extra.mode));
  }
  return rows;
}

export function t6MatrixCounts(rows: T6ProbeResult[]): {
  pass: number;
  fail: number;
  notCovered: number;
  total: number;
} {
  return {
    pass: rows.filter((r) => r.status === "PASS").length,
    fail: rows.filter((r) => r.status === "FAIL").length,
    notCovered: rows.filter((r) => r.status === "NOT-COVERED").length,
    total: rows.length,
  };
}

export function t6PublicGateClosed(): {
  publicFlag: boolean;
  disabled: boolean;
  fairLinesClosed: boolean;
  payloadError: string;
  emptyRows: boolean;
} {
  const payload = footballPublicNumbersAssembleUnavailablePayload("nfl");
  return {
    publicFlag: NFL_EDGE_BOARD_PUBLIC_ENABLED,
    disabled: isFootballPublicNumbersDisabled("nfl"),
    fairLinesClosed: isNflFairLinesCustomerSurfaceClosed(),
    payloadError: payload.error,
    emptyRows: payload.rows.length === 0 && payload.games === 0,
  };
}

export function t6GoldenPaints(): {
  kei: boolean;
  fairLine: boolean;
  edge: boolean;
  desk: boolean;
} {
  const view = t6AssembleView({
    row: t6GoldenRow(),
    oddsOverlay: [],
    notes: "control",
  });
  const leaks = collectLeaks(view);
  return {
    kei: leaks.some((l) => l.field === "kei"),
    fairLine: leaks.some((l) => l.field === "fairLine"),
    edge: leaks.some((l) => l.field === "edge"),
    desk: leaks.some((l) => l.field === "deskEdge"),
  };
}

export function t6UngatedBoardRows(
  row: T6SynthRow,
  overlay: EdgeBoardRow[] = [],
): EdgeBoardRow[] {
  let rows = fairLinesToEdgeBoardRows([row], {
    oddsAsOf:
      typeof row.oddsCapturedAt === "string" ? row.oddsCapturedAt : null,
  });
  rows = applyTotalIdentityGateToRows(rows, "nfl", T6_NOW_MS);
  if (overlay.length) {
    rows = overlayOddsOntoFairLineRows(rows, overlay);
    rows = applyTotalIdentityGateToRows(rows, "nfl", T6_NOW_MS);
  }
  return rows;
}

export function t6PlayLeanGoldenRows(): T6SynthRow[] {
  const play = setFields(t6GoldenRow(), {
    publishTagSpread: "PLAY",
    publishTagTotal: "LEAN",
    publishTagMl: "PLAY",
    actionLabelSpread: "PLAY",
    actionLabelTotal: "LEAN",
    modelEqualsKei: false,
    keiReprice: {
      applied: true,
      skipped: false,
      reason: "synth-t6-reprice",
      spreadDelta: 0.5,
      totalDelta: 0,
      qbClear: true,
      injuryClear: true,
      capped: false,
      appliedFactors: [
        {
          factor: "synth_qb",
          applied: true,
          team: T6_HOME_ABBR,
          direction: "home",
          spreadPts: 0.5,
          totalPts: 0,
          confidenceDelta: 0,
          reason: "synthetic",
        },
      ],
      consideredNotApplied: [],
    },
    decision: {
      spread: { actionLabel: "PLAY", reason: "edge" },
      total: { actionLabel: "LEAN", reason: "edge" },
    },
  });
  const lean = setFields(t6SecondGame(), {
    publishTagSpread: "LEAN",
    publishTagTotal: "PLAY",
    publishTagMl: "LEAN",
    actionLabelSpread: "LEAN",
    actionLabelTotal: "PLAY",
    modelEqualsKei: true,
    keiReprice: {
      applied: false,
      skipped: true,
      reason: "synth-t6-skip",
      spreadDelta: 0,
      totalDelta: 0,
      qbClear: true,
      injuryClear: true,
      capped: false,
      appliedFactors: [],
      consideredNotApplied: [],
    },
    decision: {
      spread: { actionLabel: "LEAN", reason: "edge" },
      total: { actionLabel: "PLAY", reason: "edge" },
    },
  });
  return [play as T6SynthRow, lean as T6SynthRow];
}

export function t6Canon(value: unknown): string {
  return JSON.stringify(value);
}

export { NFL_EDGE_BOARD_UNAVAILABLE_CODE };
