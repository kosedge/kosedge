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
  /**
   * Production fair-line rows do not carry forecastSd. Missing sd is allowed
   * (`ok: true`) and recorded here as `sd_absent` so callers can see it was
   * omitted. Present-but-invalid sd still fails.
   */
  sdAbsent?: boolean;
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

const WIN_PROB_EPS = 1e-6;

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

function ok(meta?: { sdAbsent?: boolean }): NflFailClosedVerdict {
  if (meta?.sdAbsent) {
    return { ok: true, reason: "sd_absent", sdAbsent: true };
  }
  return { ok: true, reason: null };
}

function firstFail(
  ...verdicts: Array<NflFailClosedVerdict | null | undefined>
): NflFailClosedVerdict {
  let absent: NflFailClosedVerdict | undefined;
  for (const v of verdicts) {
    if (!v) continue;
    if (!v.ok) return v;
    if (v.sdAbsent) absent = v;
  }
  return absent ?? ok();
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
  if (/^-?\d+(\.\d+)?$/.test(key)) return null;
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
  if (typeof value !== "number") return "invalid";
  if (!Number.isFinite(value)) return "invalid";
  if (Object.is(value, -0)) return "invalid";
  return "ok";
}

function firstNumber(
  row: NflAssembleFailClosedRow,
  keys: readonly string[],
): { state: NumberState; value: number | null; values: number[] } {
  let sawNull = false;
  let sawInvalid = false;
  const values: number[] = [];
  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(row, key)) continue;
    const state = numberState(row[key]);
    if (state === "ok") {
      const n = asFiniteNumber(row[key]);
      if (n != null) values.push(n);
      continue;
    }
    if (state === "null") sawNull = true;
    if (state === "invalid") sawInvalid = true;
  }
  if (sawInvalid) return { state: "invalid", value: null, values: [] };
  if (values.length) {
    return { state: "ok", value: values[0] ?? null, values };
  }
  if (sawNull) return { state: "null", value: null, values: [] };
  return { state: "missing", value: null, values: [] };
}

function pickOwnOrShared(
  row: NflAssembleFailClosedRow,
  ownKey: string,
  sharedKey: string,
): unknown {
  if (Object.prototype.hasOwnProperty.call(row, ownKey)) return row[ownKey];
  return row[sharedKey];
}

function meanReason(
  row: NflAssembleFailClosedRow,
  keys: readonly string[],
  kind: "spread" | "total" | "ml",
): NflFailClosedVerdict {
  const found = firstNumber(row, keys);
  if (found.state === "missing" || found.state === "null") {
    return fail("missing_forecast_mean");
  }
  if (found.state === "invalid" || found.value == null) {
    return fail("invalid_forecast_mean");
  }
  if (kind === "spread") {
    for (const n of found.values) {
      if (n < SPREAD_MIN || n > SPREAD_MAX) {
        return fail("forecast_mean_out_of_range");
      }
    }
    return ok();
  }
  if (kind === "total") {
    for (const n of found.values) {
      if (n < TOTAL_MIN || n > TOTAL_MAX) {
        return fail("forecast_mean_out_of_range");
      }
    }
    return ok();
  }
  return mlMeanReason(row);
}

function mlMeanReason(row: NflAssembleFailClosedRow): NflFailClosedVerdict {
  const winKeys = [
    "homeWinProb",
    "awayWinProb",
    "handicapHomeWinProb",
    "handicapAwayWinProb",
    "modelHomeWinProb",
    "modelAwayWinProb",
  ] as const;
  const americanKeys = [
    "fairHomeMl",
    "fairAwayMl",
    "handicapHomeMl",
    "handicapAwayMl",
    "modelHomeMl",
    "modelAwayMl",
  ] as const;
  const wins = firstNumber(row, winKeys);
  if (wins.state === "invalid") return fail("invalid_forecast_mean");
  if (wins.state === "missing" || wins.state === "null") {
    return fail("missing_forecast_mean");
  }
  for (const n of wins.values) {
    if (!(n > 0 && n < 1)) return fail("forecast_mean_out_of_range");
  }
  const home = asFiniteNumber(
    pickOwnOrShared(row, "handicapHomeWinProb", "homeWinProb"),
  );
  const away = asFiniteNumber(
    pickOwnOrShared(row, "handicapAwayWinProb", "awayWinProb"),
  );
  if (
    home != null &&
    away != null &&
    Math.abs(home + away - 1) > WIN_PROB_EPS
  ) {
    return fail("win_prob_identity");
  }
  const american = firstNumber(row, americanKeys);
  if (american.state === "invalid") return fail("invalid_forecast_mean");
  if (american.state === "ok") {
    for (const n of american.values) {
      if (Math.abs(n) < ML_AMERICAN_ABS_MIN) {
        return fail("forecast_mean_out_of_range");
      }
    }
  }
  return ok();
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
  // Chief (T6): production fair-line rows do not carry forecastSd. Missing or
  // null sd is allowed and recorded as sd_absent. Fail only when sd is
  // PRESENT but invalid (NaN, Inf, ≤0, out of range, wrong type).
  if (state === "missing" || state === "null") {
    return ok({ sdAbsent: true });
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
    return fail("missing_model_version");
  }
  if (typeof value !== "string") return fail("invalid_model_version");
  if (!expected) return fail("missing_model_version");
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
    return fail("missing_kickoff");
  }
  if (startBlank || dateBlank) {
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
    return fail("missing_provenance");
  }
  if (oddsBlank || projBlank) {
    return fail("one_sided_provenance");
  }
  if (typeof odds !== "string" || typeof proj !== "string") {
    return fail("invalid_provenance");
  }
  const clocks = firstFail(
    provenanceClock(odds, contract),
    provenanceClock(proj, contract),
  );
  if (!clocks.ok) return clocks;
  const oddsMs = asIsoMs(odds);
  const projMs = asIsoMs(proj);
  const kickMs = asIsoMs(row.startTime);
  if (
    oddsMs != null &&
    projMs != null &&
    kickMs != null &&
    (oddsMs > kickMs || projMs > kickMs)
  ) {
    return fail("provenance_after_kickoff");
  }
  return ok();
}

function juiceReason(value: unknown): NflFailClosedVerdict {
  const state = numberState(value);
  if (state === "missing" || state === "null") {
    return fail("one_sided_market");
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
  for (const n of line.values) {
    const lineOk = marketLineReason(n, "spread");
    if (!lineOk.ok) return lineOk;
  }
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
  for (const n of line.values) {
    const lineOk = marketLineReason(n, "total");
    if (!lineOk.ok) return lineOk;
  }
  return firstFail(
    juiceReason(row.bestTotalOverJuice),
    juiceReason(row.bestTotalUnderJuice),
  );
}

function mlMarketReason(row: NflAssembleFailClosedRow): NflFailClosedVerdict {
  const home = marketLineReason(row.marketHomeMl, "ml");
  const away = marketLineReason(row.marketAwayMl, "ml");
  const homeMissing = home.reason === "missing_market_price";
  const awayMissing = away.reason === "missing_market_price";
  if (homeMissing && awayMissing) return fail("missing_market_price");
  if (homeMissing !== awayMissing) return fail("one_sided_market");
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

function rowMatchup(row: NflAssembleFailClosedRow): string {
  const away = String(row.awayTeam ?? row.awayAbbr ?? "").trim();
  const home = String(row.homeTeam ?? row.homeAbbr ?? "").trim();
  if (away && home) return `${away} @ ${home}`;
  return "";
}

function overlayReason(
  overlays: NflFailClosedOverlay[] | undefined,
  expectedGameId: string,
  matchup: string,
): NflFailClosedVerdict {
  if (!overlays?.length) return ok();
  for (const overlay of overlays) {
    const gid = overlay.gameId;
    const overlayMatchup =
      typeof overlay.game === "string" ? overlay.game.trim() : "";
    const gidOk = typeof gid === "string" && gid.trim() === expectedGameId;
    if (gidOk) continue;
    const thisGame = !overlayMatchup || overlayMatchup === matchup;
    if (thisGame) return fail("market_game_id_mismatch");
  }
  return ok();
}

function gameIdReason(
  row: NflAssembleFailClosedRow,
  expectedGameId: string,
): NflFailClosedVerdict {
  if (!expectedGameId) return fail("game_id_mismatch");
  if (isMissing(row.gameId) || row.gameId === null) {
    return fail("game_id_mismatch");
  }
  if (typeof row.gameId !== "string" || !row.gameId.trim()) {
    return fail("game_id_mismatch");
  }
  if (row.gameId !== expectedGameId) return fail("game_id_mismatch");
  return ok();
}

function orientationReason(
  row: NflAssembleFailClosedRow,
): NflFailClosedVerdict {
  const gid = row.gameId;
  if (typeof gid !== "string") return ok();
  const m = /([A-Z0-9]{2,4})@([A-Z0-9]{2,4})$/i.exec(gid.trim());
  if (!m) return ok();
  const away = String(row.awayAbbr ?? "").trim();
  const home = String(row.homeAbbr ?? "").trim();
  if (!away || !home) return ok();
  if (
    m[1]!.toUpperCase() !== away.toUpperCase() ||
    m[2]!.toUpperCase() !== home.toUpperCase()
  ) {
    return fail("orientation_mismatch");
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
    orientationReason(row),
    overlayReason(overlays, contract.expectedGameId, rowMatchup(row)),
    kickoffReason(row, contract),
    provenanceReason(row, contract),
  );

  const spread = firstFail(
    shared,
    versionReason(row, "spread", contract),
    meanReason(row, SPREAD_MEAN_KEYS, "spread"),
    sdReason(row, "spread"),
    spreadMarketReason(row),
    spreadBookReason(row),
  );
  const total = firstFail(
    shared,
    versionReason(row, "total", contract),
    meanReason(row, TOTAL_MEAN_KEYS, "total"),
    sdReason(row, "total"),
    totalMarketReason(row),
    totalBookReason(row),
  );
  const ml = firstFail(
    shared,
    versionReason(row, "ml", contract),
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

const STRIP_BOARD_KEYS = [
  "kei",
  "modelKei",
  "fairLine",
  "edgeMagnitude",
  "keiSpreadHome",
  "keiTotal",
  "fairHomeMl",
  "fairAwayMl",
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
] as const;

function stripBoardPaint(row: EdgeBoardRow, reason: string): EdgeBoardRow {
  const next = { ...row } as EdgeBoardRow & Record<string, unknown>;
  for (const key of STRIP_BOARD_KEYS) {
    if (key in next) next[key] = undefined;
  }
  if (next.book === "market" || next.bookKey === "market") {
    next.book = undefined;
    next.bookKey = undefined;
  }
  next.decision = { reason };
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
 * The only fail-closed contract. Production paths and the T6 matrix both
 * use this shape: non-empty gameId, model pin, kickoff, provenance,
 * two-sided market/juice, and book. Missing or invalid values fail closed.
 */
export function nflFailClosedProductionContract(
  line: NflAssembleFailClosedRow,
  opts?: {
    nowMs?: number;
    expectedModelVersion?: string;
    expectedGameId?: string;
  },
): NflFailClosedContract {
  const gid =
    typeof opts?.expectedGameId === "string" && opts.expectedGameId.trim()
      ? opts.expectedGameId.trim()
      : typeof line.gameId === "string"
        ? line.gameId.trim()
        : "";
  const pin =
    (typeof opts?.expectedModelVersion === "string" &&
    opts.expectedModelVersion.trim()
      ? opts.expectedModelVersion.trim()
      : typeof line.modelVersion === "string"
        ? line.modelVersion.trim()
        : "") || "";
  return {
    nowMs: opts?.nowMs ?? Date.now(),
    expectedGameId: gid,
    expectedModelVersion: pin,
  };
}

function duplicateGameIds(lines: NflAssembleFailClosedRow[]): Set<string> {
  const seen = new Set<string>();
  const dups = new Set<string>();
  for (const line of lines) {
    const gid = typeof line.gameId === "string" ? line.gameId : "";
    if (!gid) continue;
    if (seen.has(gid)) dups.add(gid);
    else seen.add(gid);
  }
  return dups;
}

export function nflFailClosedGatesForLines(
  lines: NflAssembleFailClosedRow[],
  opts: {
    contract: NflFailClosedContractResolver;
    overlays?: NflFailClosedOverlay[];
    independent?: boolean;
  },
): NflFailClosedGate[] {
  if (!lines.length) {
    const empty = fail("empty_slate");
    return [{ spread: empty, total: empty, ml: empty }];
  }
  const dups = duplicateGameIds(lines);
  return lines.map((line) => {
    const gid = typeof line.gameId === "string" ? line.gameId : "";
    if (gid && dups.has(gid)) {
      const dup = fail("duplicate_game_id");
      return { spread: dup, total: dup, ml: dup };
    }
    return sealNflFailClosedGate(
      evaluateNflAssembleFailClosed(
        line,
        resolveFailClosedContract(line, opts.contract),
        opts.overlays,
      ),
      opts.independent ?? false,
    );
  });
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
    const anyFail = !gate.spread.ok || !gate.total.ok || !gate.ml.ok;
    if (anyFail) {
      next = {
        ...next,
        decision: null,
        keiReprice: null,
        modelEqualsKei: null,
      };
    }
    return next;
  });
}

/** Production present: same contract the customer APIs use. */
export function presentNflFailClosedFairLinesBoard(
  lines: NflFairLineRow[],
  opts?: {
    nowMs?: number;
    expectedModelVersion?: string;
    overlays?: NflFailClosedOverlay[];
    independent?: boolean;
  },
): NflFairLineRow[] {
  return presentNflFailClosedFairLines(lines, {
    contract: (line) =>
      nflFailClosedProductionContract(line, {
        nowMs: opts?.nowMs,
        expectedModelVersion: opts?.expectedModelVersion,
      }),
    overlays: opts?.overlays,
    independent: opts?.independent ?? false,
  });
}

function parsePaintedNumber(value: unknown): number | undefined {
  if (value === undefined) return undefined;
  if (
    typeof value === "number" &&
    Number.isFinite(value) &&
    !Object.is(value, -0)
  ) {
    return value;
  }
  return Number.NaN;
}

function numericOrPainted(
  preferred: unknown,
  painted: unknown,
): number | undefined {
  if (preferred === undefined) return parsePaintedNumber(painted);
  if (
    typeof preferred === "number" &&
    Number.isFinite(preferred) &&
    !Object.is(preferred, -0)
  ) {
    return preferred;
  }
  return parsePaintedNumber(preferred);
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
    homeAbbr: rec.homeAbbr,
    awayAbbr: rec.awayAbbr,
    homeTeam: rec.homeTeam,
    awayTeam: rec.awayTeam,
    startTime: commence,
    gameDate:
      typeof commence === "string" && /^\d{4}-\d{2}-\d{2}/.test(commence)
        ? commence.slice(0, 10)
        : rec.kickoffDate,
    // Converter-stamped provenance — do not copy linesAsOf onto both clocks.
    oddsCapturedAt: rec.oddsCapturedAt,
    projectionCreatedAt: rec.projectionCreatedAt,
    modelVersion: rec.modelVersion,
    forecastSd: rec.forecastSd,
  };
  if (market.includes("spread")) {
    input.spreadHome = numericOrPainted(rec.keiSpreadHome, rec.kei);
    input.bestSpreadBook = rec.bestSpreadBook ?? rec.book;
    input.stakeSpreadBook = rec.stakeSpreadBook;
    input.stakeSpreadHome = numericOrPainted(
      rec.stakeSpreadHome ?? rec.marketSpreadHome,
      rec.best ?? rec.open,
    );
    input.bestSpreadHome = numericOrPainted(rec.marketSpreadHome, rec.best);
    input.bestSpreadAwayJuice = rec.bestSpreadAwayJuice;
    input.bestSpreadHomeJuice = rec.bestSpreadHomeJuice;
  } else if (market.includes("total")) {
    input.totalMean = numericOrPainted(rec.keiTotal, rec.kei);
    input.bestTotalBook = rec.bestTotalBook ?? rec.book;
    input.stakeTotalBook = rec.stakeTotalBook;
    input.stakeTotal = numericOrPainted(
      rec.stakeTotal ?? rec.marketTotal,
      rec.best ?? rec.open,
    );
    input.bestTotal = numericOrPainted(rec.marketTotal, rec.best);
    input.bestTotalOverJuice = rec.bestTotalOverJuice;
    input.bestTotalUnderJuice = rec.bestTotalUnderJuice;
  } else if (market.includes("ml") || market.includes("moneyline")) {
    input.fairHomeMl = numericOrPainted(rec.fairHomeMl, rec.kei);
    input.fairAwayMl = rec.fairAwayMl;
    input.homeWinProb = rec.homeWinProb;
    input.awayWinProb = rec.awayWinProb;
    input.marketHomeMl = numericOrPainted(rec.marketHomeMl, rec.best);
    input.marketAwayMl = numericOrPainted(rec.marketAwayMl, rec.open);
  }
  return input;
}

/**
 * Snapshot / already-assembled board rows (full-slate governed cache) have no
 * source fair-line object. Evaluate each painted row with the production
 * contract so invalid KEI/fair/edge still fail closed at this boundary.
 *
 * Suppression is per market. A failing row does not strip other VALID rows
 * in the same game unless they share the failing input (kickoff, provenance,
 * game id, model pin already flow through `shared` in evaluate).
 */
export function applyNflFailClosedToAssembledBoard(
  rows: EdgeBoardRow[],
  opts?: { nowMs?: number; expectedModelVersion?: string },
): EdgeBoardRow[] {
  if (!rows.length) return [];
  return rows.map((row) => {
    const input = boardRowToFailClosedInput(row);
    const gid = gameIdFromBoardRow(row);
    const contract = nflFailClosedProductionContract(input, {
      nowMs: opts?.nowMs,
      expectedModelVersion: opts?.expectedModelVersion,
      expectedGameId: gid || undefined,
    });
    const gate = evaluateNflAssembleFailClosed(input, contract);
    const market = marketFromBoardRow(row);
    const verdict = market ? gate[market] : fail("unknown_market");
    if (!verdict.ok) {
      return stripBoardPaint(row, verdict.reason ?? "fail_closed");
    }
    return row;
  });
}

export { FORECAST_SD_MAX, FORECAST_SD_MIN };
