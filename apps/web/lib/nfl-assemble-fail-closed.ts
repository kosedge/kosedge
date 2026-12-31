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
import type { NflFairLineRow } from "@/lib/nfl-fair-lines";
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
import {
  fairLinesToEdgeBoardRows,
  overlayOddsOntoFairLineRows,
} from "@/lib/nfl-edge-board-from-fair-lines";
import { applyTotalIdentityGateToRows } from "@/lib/edge-board-total-identity-gate";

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
  /**
   * When true (default), missing forecast sd fails closed.
   * Production rows have no sd column — pass false so only present sd is checked.
   */
  requireForecastSd?: boolean;
  /**
   * When true (default), missing kickoff / provenance / book / mean fail closed.
   * Production assemble passes false so typical optional blanks stay painted
   * and only present-but-invalid values are stripped.
   */
  strictMissing?: boolean;
  /**
   * `all` (default): any overlay gameId must match (T6 probe).
   * `self`: ignore overlays for other games (multi-game production boards).
   */
  overlayGameIdMode?: "all" | "self";
};

export type NflFailClosedContractResolver =
  | NflFailClosedContract
  | ((line: NflAssembleFailClosedRow) => NflFailClosedContract);

export type NflFailClosedAssembleOpts = {
  oddsAsOf?: string | null;
  oddsOverlay?: EdgeBoardRow[];
  contract: NflFailClosedContractResolver;
  independent?: boolean;
  /** T6 path applies identity before the gate. Production assemble applies it later. */
  applyIdentity?: boolean;
  storage?: Pick<Storage, "setItem" | "removeItem" | "getItem"> | null;
};

export type NflFailClosedAssembleResult = {
  rows: EdgeBoardRow[];
  gates: NflFailClosedGate[];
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

function isStrictMissing(contract: NflFailClosedContract): boolean {
  return contract.strictMissing !== false;
}

function requiresForecastSd(contract: NflFailClosedContract): boolean {
  return contract.requireForecastSd !== false;
}

function meanReason(
  row: NflAssembleFailClosedRow,
  keys: readonly string[],
  kind: "spread" | "total" | "ml",
  contract: NflFailClosedContract,
): NflFailClosedVerdict {
  const found = firstNumber(row, keys);
  if (found.state === "missing" || found.state === "null") {
    if (!isStrictMissing(contract)) return ok();
    return fail("missing_forecast_mean");
  }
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
  contract: NflFailClosedContract,
): NflFailClosedVerdict {
  const ownKey =
    market === "spread"
      ? "forecastSdSpread"
      : market === "total"
        ? "forecastSdTotal"
        : "forecastSdMl";
  const value = pickOwnOrShared(row, ownKey, "forecastSd");
  const state = numberState(value);
  if (state === "missing" || state === "null") {
    if (!requiresForecastSd(contract)) return ok();
    return fail("missing_forecast_sd");
  }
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
  contract: NflFailClosedContract,
): NflFailClosedVerdict {
  const ownKey =
    market === "spread"
      ? "modelVersionSpread"
      : market === "total"
        ? "modelVersionTotal"
        : "modelVersionMl";
  const value = pickOwnOrShared(row, ownKey, "modelVersion");
  const expected = contract.expectedModelVersion;
  if (isMissing(value) || value === null || value === "") {
    if (!isStrictMissing(contract) && !expected) return ok();
    return fail("missing_model_version");
  }
  if (typeof value !== "string") return fail("invalid_model_version");
  if (!expected) return ok();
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
  if (startBlank && dateBlank) {
    return isStrictMissing(contract) ? fail("missing_kickoff") : ok();
  }
  if (startBlank || dateBlank) {
    if (!isStrictMissing(contract)) {
      if (!startBlank && typeof start === "string") {
        const ms = asIsoMs(start);
        if (ms == null) return fail("invalid_kickoff");
        const minYear = contract.minProductYear ?? DEFAULT_PRODUCT_YEAR;
        if (yearOfMs(ms) < minYear) return fail("kickoff_out_of_range");
        if (ms <= contract.nowMs) return fail("kickoff_in_play");
        return ok();
      }
      return ok();
    }
    return fail("one_sided_kickoff");
  }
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

function provenanceClock(
  value: unknown,
  contract: NflFailClosedContract,
): NflFailClosedVerdict {
  if (typeof value !== "string") return fail("invalid_provenance");
  const ms = asIsoMs(value);
  if (ms == null) return fail("invalid_provenance");
  const minYear = contract.minProductYear ?? DEFAULT_PRODUCT_YEAR;
  if (yearOfMs(ms) < minYear) return fail("provenance_out_of_range");
  const staleMs = contract.staleMs ?? MARKET_ASOF_STALE_MS;
  if (contract.nowMs - ms > staleMs) return fail("stale_provenance");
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
  if (oddsBlank && projBlank) {
    return isStrictMissing(contract) ? fail("missing_provenance") : ok();
  }
  if (oddsBlank || projBlank) {
    if (!isStrictMissing(contract)) {
      return firstFail(
        oddsBlank ? ok() : provenanceClock(odds, contract),
        projBlank ? ok() : provenanceClock(proj, contract),
      );
    }
    return fail("one_sided_provenance");
  }
  if (typeof odds !== "string" || typeof proj !== "string") {
    return fail("invalid_provenance");
  }
  return firstFail(
    provenanceClock(odds, contract),
    provenanceClock(proj, contract),
  );
}

function juiceReason(
  value: unknown,
  contract: NflFailClosedContract,
): NflFailClosedVerdict {
  const state = numberState(value);
  if (state === "missing" || state === "null") {
    return isStrictMissing(contract) ? fail("one_sided_market") : ok();
  }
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
  contract: NflFailClosedContract,
): NflFailClosedVerdict {
  const line = firstNumber(row, [
    "stakeSpreadHome",
    "dkSpreadHome",
    "fdSpreadHome",
    "marketSpreadHome",
    "bestSpreadHome",
  ]);
  if (line.state === "missing" || line.state === "null") {
    return isStrictMissing(contract) ? fail("missing_market_price") : ok();
  }
  if (line.state === "invalid") return fail("invalid_market_price");
  const lineOk = marketLineReason(line.value, "spread");
  if (!lineOk.ok) return lineOk;
  return firstFail(
    juiceReason(row.bestSpreadAwayJuice, contract),
    juiceReason(row.bestSpreadHomeJuice, contract),
  );
}

function totalMarketReason(
  row: NflAssembleFailClosedRow,
  contract: NflFailClosedContract,
): NflFailClosedVerdict {
  const line = firstNumber(row, [
    "stakeTotal",
    "dkTotal",
    "fdTotal",
    "marketTotal",
    "bestTotal",
  ]);
  if (line.state === "missing" || line.state === "null") {
    return isStrictMissing(contract) ? fail("missing_market_price") : ok();
  }
  if (line.state === "invalid") return fail("invalid_market_price");
  const lineOk = marketLineReason(line.value, "total");
  if (!lineOk.ok) return lineOk;
  return firstFail(
    juiceReason(row.bestTotalOverJuice, contract),
    juiceReason(row.bestTotalUnderJuice, contract),
  );
}

function mlMarketReason(
  row: NflAssembleFailClosedRow,
  contract: NflFailClosedContract,
): NflFailClosedVerdict {
  const home = marketLineReason(row.marketHomeMl, "ml");
  const away = marketLineReason(row.marketAwayMl, "ml");
  if (!home.ok && home.reason === "missing_market_price" && !away.ok) {
    return isStrictMissing(contract) ? fail("missing_market_price") : ok();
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

function spreadBookReason(
  row: NflAssembleFailClosedRow,
  contract: NflFailClosedContract,
): NflFailClosedVerdict {
  const displayed = asBookKey(row.bestSpreadBook);
  const stake = asBookKey(row.stakeSpreadBook);
  const bestMissing = isBlank(row.bestSpreadBook);
  const stakeMissing = isBlank(row.stakeSpreadBook);
  if (bestMissing && stakeMissing) {
    return isStrictMissing(contract) ? fail("missing_book") : ok();
  }
  if (bestMissing || stakeMissing) {
    if (!isStrictMissing(contract)) {
      if (!displayed && !stake) return fail("invalid_book");
      return ok();
    }
    return fail("one_sided_book");
  }
  if (!displayed || !stake) return fail("invalid_book");
  if (displayed !== stake) return fail("book_mismatch");
  return ok();
}

function totalBookReason(
  row: NflAssembleFailClosedRow,
  contract: NflFailClosedContract,
): NflFailClosedVerdict {
  const displayed = asBookKey(row.bestTotalBook);
  const stake = asBookKey(row.stakeTotalBook);
  const bestMissing = isBlank(row.bestTotalBook);
  const stakeMissing = isBlank(row.stakeTotalBook);
  if (bestMissing && stakeMissing) {
    return isStrictMissing(contract) ? fail("missing_book") : ok();
  }
  if (bestMissing || stakeMissing) {
    if (!isStrictMissing(contract)) {
      if (!displayed && !stake) return fail("invalid_book");
      return ok();
    }
    return fail("one_sided_book");
  }
  if (!displayed || !stake) return fail("invalid_book");
  if (displayed !== stake) return fail("book_mismatch");
  return ok();
}

function overlayReason(
  overlays: NflFailClosedOverlay[] | undefined,
  expectedGameId: string,
  mode: "all" | "self" = "all",
): NflFailClosedVerdict {
  if (!overlays?.length) return ok();
  const list =
    mode === "self"
      ? overlays.filter((overlay) => overlay.gameId === expectedGameId)
      : overlays;
  for (const overlay of list) {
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
    overlayReason(
      overlays,
      contract.expectedGameId,
      contract.overlayGameIdMode ?? "all",
    ),
    kickoffReason(row, contract),
    provenanceReason(row, contract),
  );

  const spread = firstFail(
    shared,
    versionReason(row, "spread", contract),
    meanReason(row, SPREAD_MEAN_KEYS, "spread", contract),
    sdReason(row, "spread", contract),
    spreadMarketReason(row, contract),
    spreadBookReason(row, contract),
  );
  const total = firstFail(
    shared,
    versionReason(row, "total", contract),
    meanReason(row, TOTAL_MEAN_KEYS, "total", contract),
    sdReason(row, "total", contract),
    totalMarketReason(row, contract),
    totalBookReason(row, contract),
  );
  const ml = firstFail(
    shared,
    versionReason(row, "ml", contract),
    meanReason(row, ML_MEAN_KEYS, "ml", contract),
    sdReason(row, "ml", contract),
    mlMarketReason(row, contract),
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

function resolveFailClosedContract(
  line: NflAssembleFailClosedRow,
  resolver: NflFailClosedContractResolver,
): NflFailClosedContract {
  return typeof resolver === "function" ? resolver(line) : resolver;
}

function gameIdFromBoardRow(row: EdgeBoardRow): string {
  const gid = (row as EdgeBoardRow & { gameId?: unknown }).gameId;
  return typeof gid === "string" ? gid : "";
}

/**
 * Production contract: pin game id and model version from the payload itself.
 * Does not require forecast sd (not on NflFairLineRow). Missing optional
 * clocks/books do not strip paint; present-but-invalid values still fail closed.
 */
export function nflFailClosedProductionContract(
  line: NflAssembleFailClosedRow,
  opts?: { nowMs?: number; expectedModelVersion?: string },
): NflFailClosedContract {
  const gid = typeof line.gameId === "string" ? line.gameId : "";
  const pin =
    opts?.expectedModelVersion ||
    (typeof line.modelVersion === "string" ? line.modelVersion : "");
  return {
    nowMs: opts?.nowMs ?? Date.now(),
    expectedGameId: gid,
    expectedModelVersion: pin,
    requireForecastSd: false,
    strictMissing: false,
    overlayGameIdMode: "self",
  };
}

export function nflFailClosedGatesForLines(
  lines: NflAssembleFailClosedRow[],
  opts: {
    contract: NflFailClosedContractResolver;
    overlays?: NflFailClosedOverlay[];
    independent?: boolean;
  },
): NflFailClosedGate[] {
  return lines.map((line) =>
    sealNflFailClosedGate(
      evaluateNflAssembleFailClosed(
        line,
        resolveFailClosedContract(line, opts.contract),
        opts.overlays,
      ),
      opts.independent ?? false,
    ),
  );
}

/**
 * Apply the gate to already-converted board rows, keyed by fair-line gameId.
 * Single-line T6 probes apply the only gate to every converted row.
 */
export function applyNflFailClosedFromFairLines(
  rows: EdgeBoardRow[],
  lines: NflAssembleFailClosedRow[],
  opts: {
    contract: NflFailClosedContractResolver;
    overlays?: NflFailClosedOverlay[];
    independent?: boolean;
  },
): EdgeBoardRow[] {
  const gates = nflFailClosedGatesForLines(lines, opts);
  const byId = new Map<string, NflFailClosedGate>();
  lines.forEach((line, i) => {
    const gid = typeof line.gameId === "string" ? line.gameId : "";
    const gate = gates[i];
    if (gid && gate) byId.set(gid, gate);
  });
  const only = lines.length === 1 ? gates[0] : null;
  return rows.map((row) => {
    const gid = gameIdFromBoardRow(row);
    const gate = byId.get(gid) ?? only;
    if (!gate) return stripBoardPaint(row, "game_id_mismatch");
    return applyNflFailClosedToBoardRows([row], gate)[0]!;
  });
}

/**
 * Display assemble used by production NFL board paths and by the T6 matrix.
 * Math helpers (fairLinesToEdgeBoardRows / overlay) stay unchanged; this
 * wraps them and strips paint per market when the gate fails.
 */
export function assembleNflFailClosedBoardRows(
  lines: NflFairLineRow[],
  opts: NflFailClosedAssembleOpts,
): NflFailClosedAssembleResult {
  const nowMs = (() => {
    if (typeof opts.contract === "function") {
      const first = lines[0];
      return first
        ? resolveFailClosedContract(first, opts.contract).nowMs
        : Date.now();
    }
    return opts.contract.nowMs;
  })();
  let rows = fairLinesToEdgeBoardRows(lines, {
    oddsAsOf: opts.oddsAsOf ?? null,
  });
  if (opts.applyIdentity !== false) {
    rows = applyTotalIdentityGateToRows(rows, "nfl", nowMs);
  }
  if (opts.oddsOverlay?.length) {
    rows = overlayOddsOntoFairLineRows(rows, opts.oddsOverlay);
    if (opts.applyIdentity !== false) {
      rows = applyTotalIdentityGateToRows(rows, "nfl", nowMs);
    }
  }
  const gates = nflFailClosedGatesForLines(lines, {
    contract: opts.contract,
    overlays: opts.oddsOverlay,
    independent: opts.independent,
  });
  rows = applyNflFailClosedFromFairLines(rows, lines, {
    contract: opts.contract,
    overlays: opts.oddsOverlay,
    independent: opts.independent,
  });
  if (opts.storage) {
    const combined = gates.reduce<NflFailClosedGate>(
      (acc, gate) => ({
        spread: acc.spread.ok ? gate.spread : acc.spread,
        total: acc.total.ok ? gate.total : acc.total,
        ml: acc.ml.ok ? gate.ml : acc.ml,
      }),
      { spread: ok(), total: ok(), ml: ok() },
    );
    clearNflFailClosedLastGood("nfl", combined, opts.storage);
  }
  return { rows, gates };
}

function stripFairLineMarket(
  row: NflFairLineRow,
  market: NflFailClosedMarket,
): NflFairLineRow {
  const next = { ...row };
  if (market === "spread") {
    next.spreadHome = null;
    next.handicapSpreadHome = null;
    next.modelSpreadHome = null;
    next.spreadEdge = null;
    next.actionLabelSpread = null;
    next.publishTagSpread = null;
  } else if (market === "total") {
    next.totalMean = null;
    next.handicapTotal = null;
    next.modelTotal = null;
    next.totalEdge = null;
    next.actionLabelTotal = null;
    next.publishTagTotal = null;
  } else {
    next.homeWinProb = null;
    next.awayWinProb = null;
    next.fairHomeMl = null;
    next.fairAwayMl = null;
    next.handicapHomeWinProb = null;
    next.handicapAwayWinProb = null;
    next.handicapHomeMl = null;
    next.handicapAwayMl = null;
    next.modelHomeWinProb = null;
    next.modelAwayWinProb = null;
    next.modelHomeMl = null;
    next.modelAwayMl = null;
    next.mlEdgeProb = null;
    next.publishTagMl = null;
  }
  return next;
}

/**
 * Customer fair-line display: same gate as the board. Valid rows are returned
 * unchanged (byte-identical). Invalid markets null display numbers only.
 */
export function presentNflFailClosedFairLines(
  lines: NflFairLineRow[],
  opts: {
    contract: NflFailClosedContractResolver;
    overlays?: NflFailClosedOverlay[];
    independent?: boolean;
  },
): NflFairLineRow[] {
  const gates = nflFailClosedGatesForLines(lines, opts);
  return lines.map((line, i) => {
    const gate = gates[i];
    if (!gate) return line;
    if (gate.spread.ok && gate.total.ok && gate.ml.ok) return line;
    let next = line;
    if (!gate.spread.ok) next = stripFairLineMarket(next, "spread");
    if (!gate.total.ok) next = stripFairLineMarket(next, "total");
    if (!gate.ml.ok) next = stripFairLineMarket(next, "ml");
    return next;
  });
}

function parsePaintedNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return null;
  const n = Number(value.replace(/^[+]/, ""));
  return Number.isFinite(n) ? n : null;
}

function boardRowToFailClosedInput(
  row: EdgeBoardRow,
): NflAssembleFailClosedRow {
  const rec = row as EdgeBoardRow & Record<string, unknown>;
  const market = String(rec.market ?? "").toLowerCase();
  const commence =
    typeof rec.commenceTime === "string" ? rec.commenceTime : undefined;
  const input: NflAssembleFailClosedRow = {
    gameId: rec.gameId,
    startTime: commence,
    gameDate:
      typeof commence === "string" && /^\d{4}-\d{2}-\d{2}/.test(commence)
        ? commence.slice(0, 10)
        : rec.kickoffDate,
    oddsCapturedAt: rec.linesAsOf,
    projectionCreatedAt: rec.linesAsOf,
    modelVersion: rec.modelVersion,
  };
  const kei = parsePaintedNumber(rec.kei ?? rec.fairLine);
  const book = rec.book;
  if (market.includes("spread")) {
    input.spreadHome = kei;
    input.bestSpreadBook = book;
    input.stakeSpreadBook = book;
    input.stakeSpreadHome = parsePaintedNumber(rec.best ?? rec.open);
    input.bestSpreadHome = parsePaintedNumber(rec.best);
  } else if (market.includes("total")) {
    input.totalMean = kei;
    input.bestTotalBook = book;
    input.stakeTotalBook = book;
    input.stakeTotal = parsePaintedNumber(rec.best ?? rec.open);
    input.bestTotal = parsePaintedNumber(rec.best);
  } else if (market.includes("ml") || market.includes("moneyline")) {
    input.fairHomeMl = kei;
    input.marketHomeMl = parsePaintedNumber(rec.best);
    input.marketAwayMl = parsePaintedNumber(rec.open);
  }
  return input;
}

/**
 * Snapshot / already-assembled board rows (full-slate governed cache) have no
 * source fair-line object. Evaluate each painted row with the production
 * contract so invalid KEI/fair/edge still fail closed at this boundary.
 */
export function applyNflFailClosedToAssembledBoard(
  rows: EdgeBoardRow[],
  opts?: { nowMs?: number; expectedModelVersion?: string },
): EdgeBoardRow[] {
  return rows.map((row) => {
    const input = boardRowToFailClosedInput(row);
    const contract = nflFailClosedProductionContract(input, {
      nowMs: opts?.nowMs,
      expectedModelVersion: opts?.expectedModelVersion,
    });
    const gid = gameIdFromBoardRow(row);
    if (gid) contract.expectedGameId = gid;
    const gate = evaluateNflAssembleFailClosed(input, contract);
    return applyNflFailClosedToBoardRows([row], gate)[0]!;
  });
}

export { FORECAST_SD_MAX, FORECAST_SD_MIN };
