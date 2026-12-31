/**
 * NFL assemble-boundary fail-closed gate (T6).
 *
 * Display-only. Does not change decideGame math or hygiene constants.
 * Spread, total, and moneyline are gated independently. Shared inputs
 * (kickoff, provenance, model pin, game id) fail every market.
 *
 * Never throws: bad types return a reason code. Never falls back to
 * stale / default / last-good numbers. Never renames a missing book
 * to "market".
 */

import type { EdgeBoardRow } from "@kosedge/contracts";
import type { DeskEdgeRow } from "@/lib/nfl-edges-desk-types";
import {
  MARKET_ASOF_STALE_MS,
  sanitizeMarketCaptureIso,
} from "@/lib/market-asof-stamp";
import {
  ML_AMERICAN_ABS_MIN,
  SPREAD_MAX,
  SPREAD_MIN,
  TOTAL_MAX,
  TOTAL_MIN,
} from "@/lib/nfl-market-line-hygiene";
import {
  rememberEdgeBoardLinesAsOf,
  recallEdgeBoardLinesAsOf,
} from "@/lib/edge-board-assemble-honesty";

export type NflFailClosedMarket = "spread" | "total" | "ml";

export type NflFailClosedVerdict = {
  ok: boolean;
  reason: string | null;
};

export type NflFailClosedGate = Record<
  NflFailClosedMarket,
  NflFailClosedVerdict
>;

export type NflAssembleFailClosedRow = {
  [key: string]: unknown;
};

export type NflFailClosedContract = {
  nowMs: number;
  staleMs?: number;
  expectedGameId: string;
  expectedModelVersion: string;
  /** NFL season window used only to reject far-out-of-range clocks. */
  minProductYear?: number;
};

export type NflFailClosedOverlay = {
  gameId?: unknown;
  game?: unknown;
  market?: unknown;
  book?: unknown;
  bookKey?: unknown;
};

const FORECAST_SD_MIN = 0;
const FORECAST_SD_MAX = 40;
const DEFAULT_PRODUCT_YEAR = 2020;

const SPREAD_MEAN_KEYS = [
  "spreadHome",
  "handicapSpreadHome",
  "modelSpreadHome",
] as const;
const TOTAL_MEAN_KEYS = ["totalMean", "handicapTotal", "modelTotal"] as const;
const ML_MEAN_KEYS = [
  "homeWinProb",
  "awayWinProb",
  "fairHomeMl",
  "fairAwayMl",
  "handicapHomeWinProb",
  "handicapAwayWinProb",
  "handicapHomeMl",
  "handicapAwayMl",
] as const;

function fail(reason: string): NflFailClosedVerdict {
  return { ok: false, reason };
}

function ok(): NflFailClosedVerdict {
  return { ok: true, reason: null };
}

function firstFail(
  ...verdicts: Array<NflFailClosedVerdict | null | undefined>
): NflFailClosedVerdict {
  for (const v of verdicts) {
    if (v && !v.ok) return v;
  }
  return ok();
}

function isMissing(value: unknown): boolean {
  return value === undefined;
}

function isBlank(value: unknown): boolean {
  return value === undefined || value === null || value === "";
}

function asFiniteNumber(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return value;
}

function asNonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const t = value.trim();
  return t ? t : null;
}

function asBookKey(value: unknown): string | null {
  const t = asNonEmptyString(value);
  if (!t) return null;
  const key = t.toLowerCase();
  if (key === "market") return null;
  return key;
}

function asIsoMs(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const clean = sanitizeMarketCaptureIso(value);
  if (!clean) return null;
  const ms = Date.parse(clean);
  return Number.isFinite(ms) ? ms : null;
}

function asGameDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const t = value.trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : null;
}

function yearOfMs(ms: number): number {
  return new Date(ms).getUTCFullYear();
}

type NumberState = "missing" | "null" | "invalid" | "ok";

function numberState(value: unknown): NumberState {
  if (value === undefined) return "missing";
  if (value === null) return "null";
  if (typeof value !== "number" || !Number.isFinite(value)) return "invalid";
  return "ok";
}

function firstNumber(
  row: NflAssembleFailClosedRow,
  keys: readonly string[],
): { state: NumberState; value: number | null } {
  let sawNull = false;
  let sawInvalid = false;
  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(row, key)) continue;
    const state = numberState(row[key]);
    if (state === "ok") {
      return { state: "ok", value: asFiniteNumber(row[key]) };
    }
    if (state === "null") sawNull = true;
    if (state === "invalid") sawInvalid = true;
  }
  if (sawInvalid) return { state: "invalid", value: null };
  if (sawNull) return { state: "null", value: null };
  return { state: "missing", value: null };
}

function meanReason(
  row: NflAssembleFailClosedRow,
  keys: readonly string[],
  kind: "spread" | "total" | "ml",
): NflFailClosedVerdict {
  const found = firstNumber(row, keys);
  if (found.state === "missing") return fail("missing_forecast_mean");
  if (found.state === "null") return fail("missing_forecast_mean");
  if (found.state === "invalid" || found.value == null) {
    return fail("invalid_forecast_mean");
  }
  if (kind === "spread") {
    if (found.value < SPREAD_MIN || found.value > SPREAD_MAX) {
      return fail("forecast_mean_out_of_range");
    }
  } else if (kind === "total") {
    if (found.value < TOTAL_MIN || found.value > TOTAL_MAX) {
      return fail("forecast_mean_out_of_range");
    }
  } else if (
    Math.abs(found.value) > 0 &&
    Math.abs(found.value) < 1 &&
    found.value >= 0 &&
    found.value <= 1
  ) {
    // win-prob alias — already a finite number in [0, 1]
  } else if (kind === "ml") {
    const american = firstNumber(row, [
      "fairHomeMl",
      "fairAwayMl",
      "handicapHomeMl",
      "handicapAwayMl",
    ]);
    if (american.state !== "ok" || american.value == null) {
      return fail("invalid_forecast_mean");
    }
    if (Math.abs(american.value) < ML_AMERICAN_ABS_MIN) {
      return fail("forecast_mean_out_of_range");
    }
  }
  return ok();
}

function pickOwnOrShared(
  row: NflAssembleFailClosedRow,
  ownKey: string,
  sharedKey: string,
): unknown {
  if (Object.prototype.hasOwnProperty.call(row, ownKey)) return row[ownKey];
  return row[sharedKey];
}

function sdReason(
  row: NflAssembleFailClosedRow,
  market: NflFailClosedMarket,
): NflFailClosedVerdict {
  const ownKey =
    market === "spread"
      ? "forecastSdSpread"
      : market === "total"
        ? "forecastSdTotal"
        : "forecastSdMl";
  const value = pickOwnOrShared(row, ownKey, "forecastSd");
  const state = numberState(value);
  if (state === "missing" || state === "null")
    return fail("missing_forecast_sd");
  if (state === "invalid") return fail("invalid_forecast_sd");
  const n = asFiniteNumber(value);
  if (n == null || n <= FORECAST_SD_MIN || n > FORECAST_SD_MAX) {
    return fail("forecast_sd_out_of_range");
  }
  return ok();
}

function versionReason(
  row: NflAssembleFailClosedRow,
  market: NflFailClosedMarket,
  expected: string,
): NflFailClosedVerdict {
  const ownKey =
    market === "spread"
      ? "modelVersionSpread"
      : market === "total"
        ? "modelVersionTotal"
        : "modelVersionMl";
  const value = pickOwnOrShared(row, ownKey, "modelVersion");
  if (isMissing(value) || value === null || value === "") {
    return fail("missing_model_version");
  }
  if (typeof value !== "string") return fail("invalid_model_version");
  if (value.trim() !== expected) return fail("model_version_mismatch");
  return ok();
}

function kickoffReason(
  row: NflAssembleFailClosedRow,
  contract: NflFailClosedContract,
): NflFailClosedVerdict {
  const start = row.startTime;
  const date = row.gameDate;
  const startBlank = isBlank(start);
  const dateBlank = isBlank(date);
  if (startBlank && dateBlank) return fail("missing_kickoff");
  if (startBlank || dateBlank) return fail("one_sided_kickoff");
  if (typeof start !== "string" || typeof date !== "string") {
    return fail("invalid_kickoff");
  }
  if (!asGameDate(date)) return fail("invalid_kickoff");
  const ms = asIsoMs(start);
  if (ms == null) return fail("invalid_kickoff");
  const minYear = contract.minProductYear ?? DEFAULT_PRODUCT_YEAR;
  if (yearOfMs(ms) < minYear) return fail("kickoff_out_of_range");
  if (ms <= contract.nowMs) return fail("kickoff_in_play");
  return ok();
}

function provenanceReason(
  row: NflAssembleFailClosedRow,
  contract: NflFailClosedContract,
): NflFailClosedVerdict {
  const odds = row.oddsCapturedAt;
  const proj = row.projectionCreatedAt;
  const oddsBlank = isBlank(odds);
  const projBlank = isBlank(proj);
  if (oddsBlank && projBlank) return fail("missing_provenance");
  if (oddsBlank || projBlank) return fail("one_sided_provenance");
  if (typeof odds !== "string" || typeof proj !== "string") {
    return fail("invalid_provenance");
  }
  const oddsMs = asIsoMs(odds);
  const projMs = asIsoMs(proj);
  if (oddsMs == null || projMs == null) return fail("invalid_provenance");
  const minYear = contract.minProductYear ?? DEFAULT_PRODUCT_YEAR;
  if (yearOfMs(oddsMs) < minYear || yearOfMs(projMs) < minYear) {
    return fail("provenance_out_of_range");
  }
  const staleMs = contract.staleMs ?? MARKET_ASOF_STALE_MS;
  if (contract.nowMs - oddsMs > staleMs || contract.nowMs - projMs > staleMs) {
    return fail("stale_provenance");
  }
  return ok();
}

function juiceReason(value: unknown): NflFailClosedVerdict {
  const state = numberState(value);
  if (state === "missing" || state === "null") return fail("one_sided_market");
  if (state === "invalid") return fail("invalid_juice");
  const n = asFiniteNumber(value);
  if (n == null || Math.abs(n) < ML_AMERICAN_ABS_MIN) {
    return fail("invalid_juice");
  }
  return ok();
}

function marketLineReason(
  value: unknown,
  kind: "spread" | "total" | "ml",
): NflFailClosedVerdict {
  const state = numberState(value);
  if (state === "missing" || state === "null")
    return fail("missing_market_price");
  if (state === "invalid") return fail("invalid_market_price");
  const n = asFiniteNumber(value);
  if (n == null) return fail("invalid_market_price");
  if (kind === "spread" && (n < SPREAD_MIN || n > SPREAD_MAX)) {
    return fail("market_price_out_of_range");
  }
  if (kind === "total" && (n < TOTAL_MIN || n > TOTAL_MAX)) {
    return fail("market_price_out_of_range");
  }
  if (kind === "ml" && Math.abs(n) < ML_AMERICAN_ABS_MIN) {
    return fail("market_price_out_of_range");
  }
  return ok();
}

function spreadMarketReason(
  row: NflAssembleFailClosedRow,
): NflFailClosedVerdict {
  const line = firstNumber(row, [
    "stakeSpreadHome",
    "dkSpreadHome",
    "fdSpreadHome",
    "marketSpreadHome",
    "bestSpreadHome",
  ]);
  if (line.state === "missing" || line.state === "null") {
    return fail("missing_market_price");
  }
  if (line.state === "invalid") return fail("invalid_market_price");
  const lineOk = marketLineReason(line.value, "spread");
  if (!lineOk.ok) return lineOk;
  return firstFail(
    juiceReason(row.bestSpreadAwayJuice),
    juiceReason(row.bestSpreadHomeJuice),
  );
}

function totalMarketReason(
  row: NflAssembleFailClosedRow,
): NflFailClosedVerdict {
  const line = firstNumber(row, [
    "stakeTotal",
    "dkTotal",
    "fdTotal",
    "marketTotal",
    "bestTotal",
  ]);
  if (line.state === "missing" || line.state === "null") {
    return fail("missing_market_price");
  }
  if (line.state === "invalid") return fail("invalid_market_price");
  const lineOk = marketLineReason(line.value, "total");
  if (!lineOk.ok) return lineOk;
  return firstFail(
    juiceReason(row.bestTotalOverJuice),
    juiceReason(row.bestTotalUnderJuice),
  );
}

function mlMarketReason(row: NflAssembleFailClosedRow): NflFailClosedVerdict {
  const home = marketLineReason(row.marketHomeMl, "ml");
  const away = marketLineReason(row.marketAwayMl, "ml");
  if (!home.ok && home.reason === "missing_market_price" && !away.ok) {
    return fail("missing_market_price");
  }
  if (!home.ok && home.reason === "one_sided_market") return home;
  if (!away.ok && away.reason === "one_sided_market") return away;
  if (
    (home.reason === "missing_market_price") !==
    (away.reason === "missing_market_price")
  ) {
    return fail("one_sided_market");
  }
  return firstFail(home, away);
}

function spreadBookReason(row: NflAssembleFailClosedRow): NflFailClosedVerdict {
  const displayed = asBookKey(row.bestSpreadBook);
  const stake = asBookKey(row.stakeSpreadBook);
  const bestMissing = isBlank(row.bestSpreadBook);
  const stakeMissing = isBlank(row.stakeSpreadBook);
  if (bestMissing && stakeMissing) return fail("missing_book");
  if (bestMissing || stakeMissing) return fail("one_sided_book");
  if (!displayed || !stake) return fail("invalid_book");
  if (displayed !== stake) return fail("book_mismatch");
  return ok();
}

function totalBookReason(row: NflAssembleFailClosedRow): NflFailClosedVerdict {
  const displayed = asBookKey(row.bestTotalBook);
  const stake = asBookKey(row.stakeTotalBook);
  const bestMissing = isBlank(row.bestTotalBook);
  const stakeMissing = isBlank(row.stakeTotalBook);
  if (bestMissing && stakeMissing) return fail("missing_book");
  if (bestMissing || stakeMissing) return fail("one_sided_book");
  if (!displayed || !stake) return fail("invalid_book");
  if (displayed !== stake) return fail("book_mismatch");
  return ok();
}

function overlayReason(
  overlays: NflFailClosedOverlay[] | undefined,
  expectedGameId: string,
): NflFailClosedVerdict {
  if (!overlays?.length) return ok();
  for (const overlay of overlays) {
    const gid = overlay.gameId;
    if (typeof gid !== "string" || gid !== expectedGameId) {
      return fail("market_game_id_mismatch");
    }
  }
  return ok();
}

function gameIdReason(
  row: NflAssembleFailClosedRow,
  expectedGameId: string,
): NflFailClosedVerdict {
  if (isMissing(row.gameId) || row.gameId === null) {
    return fail("game_id_mismatch");
  }
  if (typeof row.gameId !== "string" || row.gameId !== expectedGameId) {
    return fail("game_id_mismatch");
  }
  return ok();
}

/**
 * Per-market fail-closed evaluation. Shared inputs (game id, kickoff,
 * provenance) apply to every market. Model pin / SD may be per-market
 * when those aliases exist on the row.
 */
export function evaluateNflAssembleFailClosed(
  row: NflAssembleFailClosedRow,
  contract: NflFailClosedContract,
  overlays?: NflFailClosedOverlay[],
): NflFailClosedGate {
  const shared = firstFail(
    gameIdReason(row, contract.expectedGameId),
    overlayReason(overlays, contract.expectedGameId),
    kickoffReason(row, contract),
    provenanceReason(row, contract),
  );

  const spread = firstFail(
    shared,
    versionReason(row, "spread", contract.expectedModelVersion),
    meanReason(row, SPREAD_MEAN_KEYS, "spread"),
    sdReason(row, "spread"),
    spreadMarketReason(row),
    spreadBookReason(row),
  );
  const total = firstFail(
    shared,
    versionReason(row, "total", contract.expectedModelVersion),
    meanReason(row, TOTAL_MEAN_KEYS, "total"),
    sdReason(row, "total"),
    totalMarketReason(row),
    totalBookReason(row),
  );
  const ml = firstFail(
    shared,
    versionReason(row, "ml", contract.expectedModelVersion),
    meanReason(row, ML_MEAN_KEYS, "ml"),
    sdReason(row, "ml"),
    mlMarketReason(row),
  );

  return { spread, total, ml };
}

/**
 * When the probe is not a one-sided market cell, any failed market
 * fail-closes the others so leftover ML/desk edges cannot paint.
 */
export function sealNflFailClosedGate(
  gate: NflFailClosedGate,
  independent: boolean,
): NflFailClosedGate {
  if (independent) return gate;
  const failed = (["spread", "total", "ml"] as const)
    .map((m) => gate[m])
    .find((v) => !v.ok);
  if (!failed?.reason) return gate;
  return {
    spread: fail(failed.reason),
    total: fail(failed.reason),
    ml: fail(failed.reason),
  };
}

function marketFromBoardRow(row: EdgeBoardRow): NflFailClosedMarket | null {
  const market = String(
    (row as EdgeBoardRow & { market?: unknown }).market ?? "",
  ).toLowerCase();
  if (market === "spread") return "spread";
  if (market === "total") return "total";
  if (market === "ml" || market === "moneyline") return "ml";
  return null;
}

function stripBoardPaint(row: EdgeBoardRow, reason: string): EdgeBoardRow {
  const next = { ...row } as EdgeBoardRow & Record<string, unknown>;
  next.kei = undefined;
  next.modelKei = undefined;
  next.fairLine = undefined;
  next.edgeMagnitude = undefined;
  next.keiSpreadHome = undefined;
  next.keiTotal = undefined;
  next.coverProb = undefined;
  if (next.book === "market" || next.bookKey === "market") {
    next.book = undefined;
    next.bookKey = undefined;
  }
  const decision =
    next.decision && typeof next.decision === "object"
      ? { ...(next.decision as Record<string, unknown>) }
      : {};
  delete decision.edgeMagnitude;
  delete decision.edge_magnitude;
  delete decision.fairLine;
  delete decision.fair_line;
  delete decision.numericalEdge;
  delete decision.actionLabel;
  decision.reason = reason;
  next.decision = decision;
  return next as EdgeBoardRow;
}

export function applyNflFailClosedToBoardRows(
  rows: EdgeBoardRow[],
  gate: NflFailClosedGate,
): EdgeBoardRow[] {
  return rows.map((row) => {
    const market = marketFromBoardRow(row);
    if (!market) return stripBoardPaint(row, "unknown_market");
    const verdict = gate[market];
    if (verdict.ok) return row;
    return stripBoardPaint(row, verdict.reason ?? "fail_closed");
  });
}

export function applyNflFailClosedToDeskEdges(
  edges: DeskEdgeRow[],
  gate: NflFailClosedGate,
): DeskEdgeRow[] {
  return edges.filter((edge) => {
    const market = edge.marketType;
    if (market === "spread") return gate.spread.ok;
    if (market === "total") return gate.total.ok;
    if (market === "ml") return gate.ml.ok;
    return false;
  });
}

export function nflFailClosedClearsLastGood(gate: NflFailClosedGate): boolean {
  return (["spread", "total", "ml"] as const).some((m) => {
    const reason = gate[m].reason ?? "";
    return (
      reason.includes("provenance") ||
      reason.includes("kickoff") ||
      reason === "invalid_provenance" ||
      reason === "missing_provenance"
    );
  });
}

/**
 * After a fail-closed assemble, drop last-good as-of so the display path
 * cannot recall a stale stamp. No-ops when every market is ok.
 */
export function clearNflFailClosedLastGood(
  sportKey: string,
  gate: NflFailClosedGate,
  storage: Pick<Storage, "setItem" | "removeItem" | "getItem"> | null,
): string | null {
  if (!storage) return recallEdgeBoardLinesAsOf(sportKey, storage);
  if (nflFailClosedClearsLastGood(gate)) {
    rememberEdgeBoardLinesAsOf(sportKey, null, storage);
    return null;
  }
  return recallEdgeBoardLinesAsOf(sportKey, storage);
}

export { FORECAST_SD_MAX, FORECAST_SD_MIN };
