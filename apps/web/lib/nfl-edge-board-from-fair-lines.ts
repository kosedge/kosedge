/**
 * Build the NFL Edge Board from Kosedge fair-lines (spread_home / total_mean),
 * then overlay live Odds API open/best/book when available.
 */

import type { EdgeBoardRow } from "@kosedge/contracts";
import type { NflFairLineRow } from "@/lib/nfl-fair-lines";
import {
  assessConfidence,
  decideGame,
  decisionResultToApi,
  isTierConstantConfidence,
  resolveInjuryClear,
} from "@/lib/nfl-decision-engine";
import {
  displayActionLabel,
  quarantineDecisionForCustomer,
} from "@/lib/nfl-dead-tiers";
import {
  capActionAtPublishTag,
  coerceServerPublishTag,
  keepServerPublishTag,
  publishTagFromActionLabel,
} from "@/lib/nfl-publish-policy";
import { resolveNflKickoffIso } from "@/lib/nfl-schedule-kickoff";
import { coerceNflWeek } from "@/lib/nfl-edge-board-week";
import { NFL_TEAM_DIRECTORY } from "@/lib/nfl-team-intel";
import {
  isPlausibleNflCurrentDisplay,
  sanitizeNflLine,
  sanitizeNflSpread,
  sanitizeNflTotal,
  toFiniteNumber,
  type NflMarketLineKind,
} from "@/lib/nfl-market-line-hygiene";
import {
  pickLatestIso,
  sanitizeMarketCaptureIso,
} from "@/lib/market-asof-stamp";
import { scrubActionEdgeMagnitude } from "@/lib/edge-board-customer-truth";
import {
  formatMarketSpreadWithConsensus,
  formatMarketTotalWithConsensus,
  formatT4Display,
  formatT4SpreadLine,
  formatT4TotalLine,
} from "@/lib/nfl-t4-display-format";

const ET = "America/New_York";

function formatKickoffParts(iso: string | null): {
  time?: string;
  kickoffDate?: string;
  kickoffTime?: string;
} {
  if (!iso) return {};
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return {};
  const kickoffDate = d.toLocaleDateString("en-US", {
    timeZone: ET,
    month: "2-digit",
    day: "2-digit",
  });
  const kickoffTime = d.toLocaleTimeString("en-US", {
    timeZone: ET,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  return {
    kickoffDate,
    kickoffTime,
    time: `${kickoffDate} ${kickoffTime} ET`,
  };
}

function normalizeGameKey(game: string): string {
  return game
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/\s*@\s*/g, " @ ")
    .replace(/['.]/g, "")
    .trim();
}

const NFL_CODE_TO_NAME = new Map(
  NFL_TEAM_DIRECTORY.map(
    (t) => [t.code.toLowerCase(), t.name.toLowerCase()] as const,
  ),
);
const NFL_NAME_TO_CODE = new Map(
  NFL_TEAM_DIRECTORY.map(
    (t) => [t.name.toLowerCase(), t.code.toLowerCase()] as const,
  ),
);

function nflAliases(label: string): string[] {
  const raw = label.trim().toLowerCase().replace(/['.]/g, "");
  if (!raw) return [];
  const out = new Set<string>([raw]);
  const code = NFL_NAME_TO_CODE.get(raw);
  if (code) out.add(code);
  const name = NFL_CODE_TO_NAME.get(raw);
  if (name) out.add(name);
  const words = raw.split(/\s+/);
  if (words.length > 1) out.add(words[words.length - 1]!);
  return [...out];
}

export function nflEdgeBoardMatchKeys(game: string): string[] {
  const n = normalizeGameKey(game);
  const parts = n.split(/\s*@\s*/);
  if (parts.length !== 2) return [n];
  const keys: string[] = [n];
  for (const a of nflAliases(parts[0]!)) {
    for (const h of nflAliases(parts[1]!)) {
      keys.push(`${a} @ ${h}`);
    }
  }
  return [...new Set(keys)];
}

function formatJuice(price: number | null | undefined): string | undefined {
  if (price == null || !Number.isFinite(price)) return undefined;
  const n = Math.round(price);
  return n > 0 ? `+${n}` : String(n);
}

/**
 * Single market line for Edge / Action (home-side spread or total points).
 * Prefer stakeable DK/FD close, then consensus, then Current (best-of-books).
 * Invalid / non-book shapes are skipped — never painted into Action.
 */
export function resolveMarketLineForEdge(
  args: {
    stake?: number | null;
    dk?: number | null;
    fd?: number | null;
    market?: number | null;
    best?: number | null;
  },
  kind: NflMarketLineKind,
): number | null {
  for (const v of [args.stake, args.dk, args.fd, args.market, args.best]) {
    const cleaned = sanitizeNflLine(v, kind);
    if (cleaned != null) return cleaned;
  }
  return null;
}

/** Parse away-spread label ("+3.5") → home-side number (−3.5). */
export function parseAwaySpreadLabelToHome(
  label: string | null | undefined,
): number | null {
  if (label == null) return null;
  const raw = String(label).trim();
  if (!raw || raw === "—") return null;
  const n = toFiniteNumber(raw);
  return n == null ? null : -n;
}

/** Parse a home-team-sign spread label already painted on this board (R-E1). */
export function parseHomeSpreadLabel(
  label: string | null | undefined,
): number | null {
  if (label == null) return null;
  const raw = String(label)
    .trim()
    .replace(/\s+consensus$/i, "");
  if (!raw || raw === "—") return null;
  if (raw === "PK" || raw === "pk") return 0;
  return toFiniteNumber(raw);
}

/** Parse total label ("44.5" / "o44.5") → points. */
export function parseTotalLabel(
  label: string | null | undefined,
): number | null {
  if (label == null) return null;
  const raw = String(label).trim();
  if (!raw || raw === "—") return null;
  const n = parseFloat(raw.replace(/[^\d.]/g, ""));
  return Number.isFinite(n) ? n : null;
}

function parseKeiHomeSpread(label: string | null | undefined): number | null {
  return parseHomeSpreadLabel(label);
}

function rowDecisionMarketLine(row: EdgeBoardRow | undefined): number | null {
  if (!row) return null;
  const direct = (row as EdgeBoardRow & { decisionMarketLine?: number | null })
    .decisionMarketLine;
  if (direct != null && Number.isFinite(direct)) return Number(direct);
  // API-shaped decision on the row (flat market_line).
  const api = (row as EdgeBoardRow & { decision?: Record<string, unknown> })
    .decision;
  if (api && typeof api === "object") {
    const ml = api.market_line ?? api.marketLine;
    if (ml != null && Number.isFinite(Number(ml))) return Number(ml);
  }
  return null;
}

/**
 * When a dedicated decision market is empty but Current (best) exists,
 * recompute Action from KEI vs that Current so Action Edge never stays 0.0
 * while the Edge column shows a real KEI−Current gap.
 */
export function syncEdgeBoardActionsWithCurrent(
  rows: EdgeBoardRow[],
): EdgeBoardRow[] {
  // Pair spread+total by game so week / confidence stay coherent.
  const byGame = new Map<
    string,
    { spread?: EdgeBoardRow; total?: EdgeBoardRow }
  >();
  for (const row of rows) {
    const game = String(row.game ?? "");
    if (!game) continue;
    const entry = byGame.get(game) ?? {};
    if (row.market === "Spread") entry.spread = row;
    else if (row.market === "Total") entry.total = row;
    byGame.set(game, entry);
  }

  const out = rows.map((row) => ({ ...row })) as EdgeBoardRow[];
  const byId = new Map(out.map((r) => [r.id, r]));

  for (const [, pair] of byGame) {
    const spreadRow = pair.spread ? byId.get(pair.spread.id) : undefined;
    const totalRow = pair.total ? byId.get(pair.total.id) : undefined;
    if (!spreadRow && !totalRow) continue;

    const week =
      coerceNflWeek(
        (spreadRow as EdgeBoardRow & { week?: unknown })?.week ??
          (totalRow as EdgeBoardRow & { week?: unknown })?.week,
      ) ?? null;
    const homeAbbr =
      (spreadRow as EdgeBoardRow & { homeAbbr?: string })?.homeAbbr ??
      (totalRow as EdgeBoardRow & { homeAbbr?: string })?.homeAbbr;
    const awayAbbr =
      (spreadRow as EdgeBoardRow & { awayAbbr?: string })?.awayAbbr ??
      (totalRow as EdgeBoardRow & { awayAbbr?: string })?.awayAbbr;

    const fairSpread =
      (spreadRow as EdgeBoardRow & { keiSpreadHome?: number })?.keiSpreadHome ??
      parseKeiHomeSpread(
        typeof spreadRow?.kei === "string" ? spreadRow.kei : undefined,
      );
    const fairTotal =
      (totalRow as EdgeBoardRow & { keiTotal?: number })?.keiTotal ??
      parseTotalLabel(
        typeof totalRow?.kei === "string" ? totalRow.kei : undefined,
      );

    const decisionSpreadMkt = rowDecisionMarketLine(spreadRow);
    const decisionTotalMkt = rowDecisionMarketLine(totalRow);

    // Dedicated Mkt (stake/consensus already baked into decision) wins when set
    // and book-shaped. Else Current = row.best (Odds overlay / best-of-books).
    const currentSpreadHome =
      sanitizeNflSpread(decisionSpreadMkt).value ??
      sanitizeNflSpread(
        (spreadRow as EdgeBoardRow & { marketSpreadHome?: number })
          ?.marketSpreadHome,
      ).value ??
      sanitizeNflSpread(
        parseHomeSpreadLabel(
          typeof spreadRow?.best === "string" ? spreadRow.best : undefined,
        ),
      ).value;
    const currentTotal =
      sanitizeNflTotal(decisionTotalMkt).value ??
      sanitizeNflTotal(
        (totalRow as EdgeBoardRow & { marketTotal?: number })?.marketTotal,
      ).value ??
      sanitizeNflTotal(
        parseTotalLabel(
          typeof totalRow?.best === "string" ? totalRow.best : undefined,
        ),
      ).value;

    const needSpreadRefresh =
      fairSpread != null &&
      currentSpreadHome != null &&
      (decisionSpreadMkt == null ||
        ((spreadRow as EdgeBoardRow & { edgeMagnitude?: number })
          .edgeMagnitude === 0 &&
          Math.abs(fairSpread - currentSpreadHome) > 1e-6));
    const needTotalRefresh =
      fairTotal != null &&
      currentTotal != null &&
      (decisionTotalMkt == null ||
        ((totalRow as EdgeBoardRow & { edgeMagnitude?: number })
          .edgeMagnitude === 0 &&
          Math.abs(fairTotal - currentTotal) > 1e-6));

    if (!needSpreadRefresh && !needTotalRefresh) continue;

    const local = decideGame({
      week,
      fairSpreadHome: fairSpread,
      marketSpreadHome: currentSpreadHome,
      fairTotal,
      marketTotal: currentTotal,
      homeAbbr,
      awayAbbr,
      openingSpreadHome: parseHomeSpreadLabel(
        typeof spreadRow?.open === "string" ? spreadRow.open : undefined,
      ),
      openingTotal: parseTotalLabel(
        typeof totalRow?.open === "string" ? totalRow.open : undefined,
      ),
      confidence: assessConfidence({ injuryClear: true }),
      priceStillAvailableSpread: currentSpreadHome != null,
      priceStillAvailableTotal: currentTotal != null,
    });

    if (spreadRow && needSpreadRefresh) {
      const s = spreadRow as EdgeBoardRow & {
        actionLabel?: string;
        edgeMagnitude?: number | null;
        decision?: ReturnType<typeof decisionResultToApi>;
        fairLine?: number | null;
        decisionMarketLine?: number | null;
        coverProb?: number | null;
        playToNotes?: string;
        playToPlay?: number;
        playToLean?: number;
        playToPass?: number;
        isBestBet?: boolean;
        keyNumberCross?: boolean;
        weekRegime?: string;
        modelConfidenceScore?: number;
        modelConfidenceBand?: string;
        modelConfidenceTierConstant?: boolean;
        marketSpreadHome?: number;
      };
      s.actionLabel = displayActionLabel(local.spread.actionLabel) ?? undefined;
      // Honest empty when market still missing — never fake 0.0 theater.
      s.edgeMagnitude =
        local.spread.marketLine == null &&
        local.spread.reason === "missing_fair_or_market"
          ? undefined
          : scrubActionEdgeMagnitude({
              fair: local.spread.fairLine,
              market: local.spread.marketLine,
              edgeMagnitude: local.spread.edgeMagnitude,
              kind: "handicap",
            });
      s.decision = quarantineDecisionForCustomer(
        decisionResultToApi(local.spread),
      );
      s.fairLine = local.spread.fairLine;
      s.decisionMarketLine = local.spread.marketLine;
      s.coverProb = local.spread.coverProb ?? undefined;
      s.playToNotes = local.spread.playTo?.notes;
      s.playToPlay = local.spread.playTo?.playTo;
      s.playToLean = local.spread.playTo?.leanTo;
      s.playToPass = local.spread.playTo?.passFrom;
      // Customer assemble: omit isBestBet key (quarantine scrub / NFL-V3).
      delete s.isBestBet;
      s.keyNumberCross = local.spread.keyNumberCross;
      s.weekRegime = local.weekRegime;
      s.modelConfidenceScore = local.modelConfidence.score;
      s.modelConfidenceBand = local.modelConfidence.band;
      s.modelConfidenceTierConstant = isTierConstantConfidence(
        local.modelConfidence,
      );
      s.marketSpreadHome = currentSpreadHome ?? s.marketSpreadHome;
    }

    if (totalRow && needTotalRefresh) {
      const t = totalRow as EdgeBoardRow & {
        actionLabel?: string;
        edgeMagnitude?: number | null;
        decision?: ReturnType<typeof decisionResultToApi>;
        fairLine?: number | null;
        decisionMarketLine?: number | null;
        coverProb?: number | null;
        playToNotes?: string;
        playToPlay?: number;
        playToLean?: number;
        playToPass?: number;
        isBestBet?: boolean;
        keyNumberCross?: boolean;
        weekRegime?: string;
        modelConfidenceScore?: number;
        modelConfidenceBand?: string;
        modelConfidenceTierConstant?: boolean;
        marketTotal?: number;
      };
      t.actionLabel = displayActionLabel(local.total.actionLabel) ?? undefined;
      t.edgeMagnitude =
        local.total.marketLine == null &&
        local.total.reason === "missing_fair_or_market"
          ? undefined
          : scrubActionEdgeMagnitude({
              fair: local.total.fairLine,
              market: local.total.marketLine,
              edgeMagnitude: local.total.edgeMagnitude,
              kind: "total",
            });
      t.decision = quarantineDecisionForCustomer(
        decisionResultToApi(local.total),
      );
      t.fairLine = local.total.fairLine;
      t.decisionMarketLine = local.total.marketLine;
      t.coverProb = local.total.coverProb ?? undefined;
      t.playToNotes = local.total.playTo?.notes;
      t.playToPlay = local.total.playTo?.playTo;
      t.playToLean = local.total.playTo?.leanTo;
      t.playToPass = local.total.playTo?.passFrom;
      // Customer assemble: omit isBestBet key (quarantine scrub / NFL-V3).
      delete t.isBestBet;
      t.keyNumberCross = local.total.keyNumberCross;
      t.weekRegime = local.weekRegime;
      t.modelConfidenceScore = local.modelConfidence.score;
      t.modelConfidenceBand = local.modelConfidence.band;
      t.modelConfidenceTierConstant = isTierConstantConfidence(
        local.modelConfidence,
      );
      t.marketTotal = currentTotal ?? t.marketTotal;
    }
  }

  for (const row of out) {
    capSyncedActionToPublishTag(row);
  }
  return out;
}

function capSyncedActionToPublishTag(row: EdgeBoardRow): void {
  const r = row as EdgeBoardRow & {
    actionLabel?: string;
    publishTag?: string | null;
    decision?: {
      action_label?: string;
      actionLabel?: string;
    } | null;
  };
  const capped = capActionAtPublishTag(r.publishTag, r.actionLabel);
  r.actionLabel = capped;
  const decision = r.decision;
  if (decision && typeof decision === "object") {
    decision.action_label = capped;
    decision.actionLabel = capped;
  }
}

/**
 * Market vintage for Edge Board linesAsOf — same sources as fair-lines.
 * pickLatestIso(row oddsCapturedAt, payload odds_as_of/oddsAsOf).
 * Never uses board generation / request clock (boardAsOf ignored — invent-now).
 * sanitizeMarketCaptureIso rejects Python datetime.now() µs near request.
 * Blank sources → undefined (honest unavailable). Never Date.now().
 */
export function resolveEdgeBoardLinesAsOf(opts: {
  oddsCapturedAt?: string | null;
  /** Payload-level Odds API / stored market vintage (odds_as_of). */
  oddsAsOf?: string | null;
  /** Ignored — often request/board generation now(); not book last_update. */
  boardAsOf?: string | null;
  maxAgeMs?: number;
}): string | undefined {
  void opts.boardAsOf;
  void opts.maxAgeMs;
  return pickLatestIso(opts.oddsCapturedAt, opts.oddsAsOf) ?? undefined;
}

/**
 * Board-level as-of: latest among row stamps + payload odds_as_of.
 * Same market vintage contract as fair-lines; never invents a clock.
 * Accepts EdgeBoardRow-shaped objects (`[x: string]: unknown` + optional fields).
 */
export function resolveEdgeBoardBoardLinesAsOf(
  rows: ReadonlyArray<{
    [key: string]: unknown;
    linesAsOf?: string | null;
  }>,
  payloadOddsAsOf?: string | null,
): string | null {
  return pickLatestIso(
    ...rows.map((r) => (typeof r.linesAsOf === "string" ? r.linesAsOf : null)),
    payloadOddsAsOf,
  );
}

/**
 * One Spread + one Total row per fair-line game.
 * KEI always set from Kosedge.
 * Open = first-captured open when available (never invented as current).
 * Best = current best-of-books / consensus (moves on odds refresh).
 */
export function fairLinesToEdgeBoardRows(
  lines: NflFairLineRow[],
  opts?: { oddsAsOf?: string | null; boardAsOf?: string | null },
): EdgeBoardRow[] {
  const rows: EdgeBoardRow[] = [];
  const oddsAsOf = opts?.oddsAsOf ?? null;
  // boardAsOf retained for call-site compat; resolve ignores it (invent-now).
  const boardAsOf = opts?.boardAsOf ?? null;

  for (const line of lines) {
    const game = `${line.awayTeam} @ ${line.homeTeam}`;
    const commenceTime =
      resolveNflKickoffIso({
        gameId: line.gameId,
        season: line.season,
        week: line.week,
        awayAbbr: line.awayAbbr,
        homeAbbr: line.homeAbbr,
        startTime: line.startTime,
        gameDate: line.gameDate,
      }) ?? undefined;
    const kickoff = formatKickoffParts(commenceTime ?? null);
    const idBase =
      line.gameId ||
      `${line.awayAbbr}-${line.homeAbbr}-${commenceTime ?? "tba"}`;

    const handicapSpread = line.displayContract
      ? line.displayContract.fair_home_spread
      : (line.handicapSpreadHome ?? line.spreadHome);
    const handicapTotal = line.displayContract
      ? line.displayContract.fair_total
      : (line.handicapTotal ?? line.totalMean);
    const t4Formatted = line.displayContract
      ? formatT4Display(line.displayContract)
      : null;
    const keiHome = t4Formatted
      ? t4Formatted.fairSpread
      : handicapSpread != null
        ? formatT4SpreadLine(handicapSpread)
        : undefined;
    const keiTotal = t4Formatted
      ? t4Formatted.fairTotal
      : handicapTotal != null
        ? formatT4TotalLine(handicapTotal)
        : undefined;
    // Research Model — identity with the T4 joint when the contract is present.
    const modelKeiHome = t4Formatted
      ? t4Formatted.fairSpread
      : line.modelSpreadHome != null
        ? formatT4SpreadLine(line.modelSpreadHome)
        : undefined;
    const modelKeiTotal = t4Formatted
      ? t4Formatted.fairTotal
      : line.modelTotal != null
        ? formatT4TotalLine(line.modelTotal)
        : undefined;
    // Current = latest consensus / best-of-books (moves with odds refresh).
    // Only paint book-shaped numbers; AVG tenths become honest —.
    const sanitizedBestSpread = sanitizeNflSpread(line.bestSpreadHome).value;
    const sanitizedMarketSpread = sanitizeNflSpread(
      line.marketSpreadHome,
    ).value;
    const paintedSpreadHome = sanitizedBestSpread ?? sanitizedMarketSpread;
    const sanitizedBestTotal = sanitizeNflTotal(line.bestTotal).value;
    const sanitizedMarketTotal = sanitizeNflTotal(line.marketTotal).value;
    const paintedTotal = sanitizedBestTotal ?? sanitizedMarketTotal;
    // Home-team spread sign on both model and market (R-E1). 2-dp so
    // quarter-point consensus lines survive (R-E2). Consensus labeled (R-E3).
    const marketHomeSpread = t4Formatted
      ? formatMarketSpreadWithConsensus(t4Formatted)
      : paintedSpreadHome != null
        ? formatT4SpreadLine(paintedSpreadHome)
        : undefined;
    const marketTotal = t4Formatted
      ? formatMarketTotalWithConsensus(t4Formatted)
      : paintedTotal != null
        ? formatT4TotalLine(paintedTotal)
        : undefined;
    const bestHomeSpread = marketHomeSpread;
    const bestTotal = marketTotal;
    const bestSpreadBook =
      sanitizedBestSpread != null
        ? (line.bestSpreadBook ?? undefined)
        : undefined;
    const bestTotalBook =
      sanitizedBestTotal != null
        ? (line.bestTotalBook ?? undefined)
        : undefined;
    // Open = first-captured / official open only. Never invent open = current.
    // Home-team sign, up to 2 decimals (R-E1 / R-E2).
    const openHomeSpread =
      line.openSpreadHome != null
        ? formatT4SpreadLine(line.openSpreadHome)
        : undefined;
    const openTotal =
      line.openTotal != null ? formatT4TotalLine(line.openTotal) : undefined;
    const linesAsOf = resolveEdgeBoardLinesAsOf({
      oddsCapturedAt: line.oddsCapturedAt,
      oddsAsOf,
      boardAsOf,
    });

    const week = coerceNflWeek(line.week) ?? undefined;
    const seasonType = line.seasonType ?? undefined;
    let publishTagSpread = line.publishTagSpread ?? undefined;
    let publishTagTotal = line.publishTagTotal ?? undefined;

    // Single market input for Edge/Action: stake → DK/FD → consensus → Current.
    // Garbage Current (3.8 / −3.58) is not a market — Action stays honest —.
    const compareSpread =
      paintedSpreadHome == null
        ? null
        : resolveMarketLineForEdge(
            {
              stake: line.stakeSpreadHome,
              dk: line.dkSpreadHome,
              fd: line.fdSpreadHome,
              market: line.marketSpreadHome,
              best: line.bestSpreadHome,
            },
            "spread",
          );
    const compareTotal =
      paintedTotal == null
        ? null
        : resolveMarketLineForEdge(
            {
              stake: line.stakeTotal,
              dk: line.dkTotal,
              fd: line.fdTotal,
              market: line.marketTotal,
              best: line.bestTotal,
            },
            "total",
          );

    // Prefer server decision only when it already graded vs a usable book-shaped market.
    const serverSpreadMktRaw = line.decision?.spread?.marketLine ?? null;
    const serverTotalMktRaw = line.decision?.total?.marketLine ?? null;
    const serverSpreadMkt = sanitizeNflSpread(serverSpreadMktRaw).value;
    const serverTotalMkt = sanitizeNflTotal(serverTotalMktRaw).value;
    const serverHadMarket =
      (serverSpreadMktRaw != null &&
        Number.isFinite(Number(serverSpreadMktRaw))) ||
      (serverTotalMktRaw != null && Number.isFinite(Number(serverTotalMktRaw)));
    const serverMarketValid = serverSpreadMkt != null || serverTotalMkt != null;
    const serverDecisionUsable =
      line.decision != null &&
      (serverMarketValid ||
        (!serverHadMarket && compareSpread == null && compareTotal == null));

    const decisionBundle = serverDecisionUsable
      ? line.decision!
      : (() => {
          const local = decideGame({
            week: line.week,
            // Fair for tags = KEI only. Missing KEI stays unavailable.
            fairSpreadHome: line.spreadHome ?? line.handicapSpreadHome,
            marketSpreadHome: compareSpread,
            fairTotal: line.totalMean ?? line.handicapTotal,
            marketTotal: compareTotal,
            modelFairSpreadHome:
              line.modelFairSpreadHome ?? line.modelSpreadHome,
            keiFairSpreadHome:
              line.keiFairSpreadHome ??
              line.handicapSpreadHome ??
              line.spreadHome,
            modelFairTotal: line.modelFairTotal ?? line.modelTotal,
            keiFairTotal:
              line.keiFairTotal ?? line.handicapTotal ?? line.totalMean,
            homeAbbr: line.homeAbbr,
            awayAbbr: line.awayAbbr,
            openingSpreadHome: line.openSpreadHome,
            openingTotal: line.openTotal,
            confidence: assessConfidence({
              // Reprice log present: missing injury_clear → false. No log → not a wire miss.
              injuryClear: line.keiReprice
                ? resolveInjuryClear(line.keiReprice.injuryClear)
                : true,
              qbClear: line.keiReprice?.qbClear !== false,
            }),
            priceStillAvailableSpread: compareSpread != null,
            priceStillAvailableTotal: compareTotal != null,
          });
          return {
            doctrine: local.doctrine,
            week: local.week,
            weekRegime: local.weekRegime,
            spread: local.spread,
            total: local.total,
            edgeMagnitudeSpread: local.edgeMagnitudeSpread,
            edgeMagnitudeTotal: local.edgeMagnitudeTotal,
            modelConfidence: local.modelConfidence,
            actionLabelSpread: local.actionLabelSpread,
            actionLabelTotal: local.actionLabelTotal,
          };
        })();

    const spreadDecision = decisionBundle.spread;
    const totalDecision = decisionBundle.total;
    const actionLabelSpread =
      (serverDecisionUsable ? line.actionLabelSpread : null) ??
      decisionBundle.actionLabelSpread ??
      spreadDecision?.actionLabel ??
      null;
    const actionLabelTotal =
      (serverDecisionUsable ? line.actionLabelTotal : null) ??
      decisionBundle.actionLabelTotal ??
      totalDecision?.actionLabel ??
      null;

    // Ryan lock SoT: never rebuild a stronger action than the server publish
    // tag. Missing server tag is PASS, not a fromAction fallback. Do not
    // demote the stored publish tag when the local action is weaker.
    const serverSpreadTag = coerceServerPublishTag(publishTagSpread);
    const serverTotalTag = coerceServerPublishTag(publishTagTotal);
    publishTagSpread = serverSpreadTag;
    publishTagTotal = serverTotalTag;
    const spreadActionForRow = keepServerPublishTag(
      serverSpreadTag,
      publishTagFromActionLabel(actionLabelSpread),
    );
    const totalActionForRow = keepServerPublishTag(
      serverTotalTag,
      publishTagFromActionLabel(actionLabelTotal),
    );

    const sharedMatchup = {
      gameId: line.gameId || undefined,
      awayAbbr: line.awayAbbr,
      homeAbbr: line.homeAbbr,
      homeWinProb: line.homeWinProb ?? undefined,
      awayWinProb: line.awayWinProb ?? undefined,
      keiSpreadHome: handicapSpread ?? undefined,
      marketSpreadHome: compareSpread ?? undefined,
      keiTotal: handicapTotal ?? undefined,
      marketTotal: compareTotal ?? undefined,
      gamesPlayedAway: week === 1 ? 0 : undefined,
      gamesPlayedHome: week === 1 ? 0 : undefined,
    };

    // Fail-closed re-gate reads numeric/provenance fields, not formatted
    // display strings. Carry them alongside kei / juice paint.
    const failClosedStamp = {
      modelVersion: line.modelVersion || undefined,
      projectionCreatedAt: line.projectionCreatedAt ?? undefined,
      oddsCapturedAt: line.oddsCapturedAt ?? undefined,
      fairHomeMl: line.fairHomeMl ?? undefined,
      fairAwayMl: line.fairAwayMl ?? undefined,
      marketHomeMl: line.marketHomeMl ?? undefined,
      marketAwayMl: line.marketAwayMl ?? undefined,
    };

    rows.push({
      id: `${idBase}-spread`,
      game,
      time: kickoff.time,
      kickoffDate: kickoff.kickoffDate,
      kickoffTime: kickoff.kickoffTime,
      commenceTime,
      market: "Spread",
      // Open immutable once set from first capture; Current in `best`.
      open: openHomeSpread,
      best: bestHomeSpread ?? marketHomeSpread,
      book:
        bestSpreadBook ??
        (bestHomeSpread || marketHomeSpread ? "market" : undefined),
      bookKey:
        bestSpreadBook ??
        (bestHomeSpread || marketHomeSpread ? "market" : undefined),
      openJuice: undefined,
      openJuiceHome: undefined,
      bestJuice: formatJuice(line.bestSpreadAwayJuice),
      bestJuiceHome: formatJuice(line.bestSpreadHomeJuice),
      // Numeric juice + stake book alongside the formatted juice string.
      bestSpreadAwayJuice: line.bestSpreadAwayJuice ?? undefined,
      bestSpreadHomeJuice: line.bestSpreadHomeJuice ?? undefined,
      stakeSpreadBook: line.stakeSpreadBook ?? undefined,
      stakeSpreadHome: line.stakeSpreadHome ?? undefined,
      bestSpreadBook: bestSpreadBook ?? undefined,
      kei: keiHome,
      modelKei: modelKeiHome,
      week,
      seasonType,
      linesAsOf,
      publishTag: publishTagSpread,
      actionLabel: spreadActionForRow,
      decision: spreadDecision
        ? quarantineDecisionForCustomer(decisionResultToApi(spreadDecision))
        : undefined,
      edgeMagnitude:
        spreadDecision?.marketLine == null &&
        spreadDecision?.reason === "missing_fair_or_market"
          ? undefined
          : scrubActionEdgeMagnitude({
              fair: spreadDecision?.fairLine ?? handicapSpread,
              market: spreadDecision?.marketLine ?? compareSpread,
              edgeMagnitude: spreadDecision?.edgeMagnitude,
              kind: "handicap",
            }),
      modelConfidenceScore: decisionBundle.modelConfidence?.score,
      modelConfidenceBand: decisionBundle.modelConfidence?.band,
      modelConfidenceTierConstant: decisionBundle.modelConfidence
        ? isTierConstantConfidence(decisionBundle.modelConfidence)
        : undefined,
      unresolvedFlags: decisionBundle.modelConfidence?.unresolvedFlags,
      coverProb: spreadDecision?.coverProb ?? undefined,
      playToNotes: spreadDecision?.playTo?.notes,
      playToPlay: spreadDecision?.playTo?.playTo,
      playToLean: spreadDecision?.playTo?.leanTo,
      playToPass: spreadDecision?.playTo?.passFrom,
      fairLine: spreadDecision?.fairLine,
      decisionMarketLine: spreadDecision?.marketLine,
      keyNumberCross: spreadDecision?.keyNumberCross,
      weekRegime: decisionBundle.weekRegime,
      ...sharedMatchup,
      ...failClosedStamp,
    } as EdgeBoardRow);

    rows.push({
      id: `${idBase}-total`,
      game,
      time: kickoff.time,
      kickoffDate: kickoff.kickoffDate,
      kickoffTime: kickoff.kickoffTime,
      commenceTime,
      market: "Total",
      modelPeriod: "fg",
      open: openTotal,
      best: bestTotal ?? marketTotal,
      book: bestTotalBook ?? (bestTotal || marketTotal ? "market" : undefined),
      bookKey:
        bestTotalBook ?? (bestTotal || marketTotal ? "market" : undefined),
      openJuice: undefined,
      openJuiceHome: undefined,
      bestJuice: formatJuice(line.bestTotalOverJuice),
      bestJuiceHome: formatJuice(line.bestTotalUnderJuice),
      bestTotalOverJuice: line.bestTotalOverJuice ?? undefined,
      bestTotalUnderJuice: line.bestTotalUnderJuice ?? undefined,
      stakeTotalBook: line.stakeTotalBook ?? undefined,
      stakeTotal: line.stakeTotal ?? undefined,
      bestTotalBook: bestTotalBook ?? undefined,
      kei: keiTotal,
      modelKei: modelKeiTotal,
      week,
      seasonType,
      linesAsOf,
      publishTag: publishTagTotal,
      actionLabel: totalActionForRow,
      decision: totalDecision
        ? quarantineDecisionForCustomer(decisionResultToApi(totalDecision))
        : undefined,
      edgeMagnitude:
        totalDecision?.marketLine == null &&
        totalDecision?.reason === "missing_fair_or_market"
          ? undefined
          : scrubActionEdgeMagnitude({
              fair: totalDecision?.fairLine ?? handicapTotal,
              market: totalDecision?.marketLine ?? compareTotal,
              edgeMagnitude: totalDecision?.edgeMagnitude,
              kind: "total",
            }),
      modelConfidenceScore: decisionBundle.modelConfidence?.score,
      modelConfidenceBand: decisionBundle.modelConfidence?.band,
      modelConfidenceTierConstant: decisionBundle.modelConfidence
        ? isTierConstantConfidence(decisionBundle.modelConfidence)
        : undefined,
      unresolvedFlags: decisionBundle.modelConfidence?.unresolvedFlags,
      coverProb: totalDecision?.coverProb ?? undefined,
      playToNotes: totalDecision?.playTo?.notes,
      playToPlay: totalDecision?.playTo?.playTo,
      playToLean: totalDecision?.playTo?.leanTo,
      playToPass: totalDecision?.playTo?.passFrom,
      fairLine: totalDecision?.fairLine,
      decisionMarketLine: totalDecision?.marketLine,
      keyNumberCross: totalDecision?.keyNumberCross,
      weekRegime: decisionBundle.weekRegime,
      ...sharedMatchup,
      ...failClosedStamp,
    } as EdgeBoardRow);
    // Moneyline is not a converter board row (Chief / MVL: scope creep —
    // overlayKind treats non-Total as spread; ML book identity is unfinished).
    // ML fail-closed coverage is desk + fair-line present + test-only ML rows.
  }

  return rows;
}

function rowWeek(row: EdgeBoardRow): number | null {
  return coerceNflWeek((row as EdgeBoardRow & { week?: unknown }).week);
}

function hasSportsbookPrice(row: EdgeBoardRow): boolean {
  const bookKey = String(
    (row as EdgeBoardRow & { bookKey?: string }).bookKey ?? "",
  ).toLowerCase();
  return Boolean(row.best) && Boolean(bookKey) && bookKey !== "keinfl";
}

function rowHasKei(row: EdgeBoardRow): boolean {
  return Boolean(row.kei && String(row.kei).trim() && String(row.kei) !== "—");
}

/**
 * NFL Edge Board is projection-backed (REG fair-lines). Drop odds-only extras
 * (common in PRE) that have Open/Best but no KEINFL — avoids empty-KEI noise.
 */
export function filterNflProjectionBackedRows(
  rows: EdgeBoardRow[],
): EdgeBoardRow[] {
  const keiGames = new Set<string>();
  for (const row of rows) {
    if (row.game && rowHasKei(row)) keiGames.add(row.game);
  }
  if (keiGames.size === 0) return [];
  return rows.filter((row) => row.game != null && keiGames.has(row.game));
}

function rowSeasonType(row: EdgeBoardRow): string {
  return String(
    (row as EdgeBoardRow & { seasonType?: string }).seasonType ?? "",
  )
    .trim()
    .toUpperCase();
}

/**
 * Week 1 / single-week tab: strict week match, REG only.
 * Empty stays empty — never fall through to another week or the full slate.
 * PRE exhibitions are excluded even if they share a week number.
 */
export function filterNflStrictWeekRows(
  rows: EdgeBoardRow[],
  week: number,
): EdgeBoardRow[] {
  const target = Number.isFinite(week) ? Math.max(1, Math.trunc(week)) : 1;
  return rows.filter((row) => {
    if (rowWeek(row) !== target) return false;
    const st = rowSeasonType(row);
    if (st === "PRE" || st === "POST") return false;
    return true;
  });
}

/**
 * Live / current-week helper. If that week is missing from the pull window
 * (early season / clock skew), show the nearest upcoming week — never dump
 * the full multi-week board as a silent fallback.
 * Prefer filterNflStrictWeekRows for the launch Week 1 tab.
 */
export function filterNflCurrentWeekRows(
  rows: EdgeBoardRow[],
  currentWeek: number,
): EdgeBoardRow[] {
  const week = Number.isFinite(currentWeek) ? Math.max(1, currentWeek) : 1;
  const strict = filterNflStrictWeekRows(rows, week);
  if (strict.length > 0) return strict;

  const weeks = [
    ...new Set(
      rows
        .map(rowWeek)
        .filter(
          (w): w is number => typeof w === "number" && Number.isFinite(w),
        ),
    ),
  ].sort((a, b) => a - b);
  if (weeks.length === 0) {
    // Week missing from payload (schema / join gap). Keep rows so the assembler
    // can stamp currentWeek for season gates — do not silently empty the board.
    return rows.filter((row) => {
      const st = rowSeasonType(row);
      return st !== "PRE" && st !== "POST";
    });
  }

  const next = weeks.find((w) => w >= week) ?? weeks[weeks.length - 1]!;
  return filterNflStrictWeekRows(rows, next);
}

/** Full season board = every game we currently have sportsbook odds on. */
export function filterNflOddsPostedRows(rows: EdgeBoardRow[]): EdgeBoardRow[] {
  const pricedGames = new Set<string>();
  for (const row of rows) {
    if (row.game && hasSportsbookPrice(row)) {
      pricedGames.add(row.game);
    }
  }
  // Odds slate with no books yet: keep projection-backed rows (empty Open/Best)
  // rather than inventing a sportsbook slate.
  if (pricedGames.size === 0) return filterNflProjectionBackedRows(rows);
  return rows.filter((row) => row.game != null && pricedGames.has(row.game));
}

/** @deprecated use filterNflCurrentWeekRows / filterNflOddsPostedRows */
export function filterNflLiveMarketRows(rows: EdgeBoardRow[]): EdgeBoardRow[] {
  return filterNflOddsPostedRows(rows);
}

/** Put live-book games first so Open/Best aren't buried under provisional rows. */
export function sortNflEdgeBoardRows(rows: EdgeBoardRow[]): EdgeBoardRow[] {
  const rank = (row: EdgeBoardRow): number => {
    const bookKey = String(
      (row as EdgeBoardRow & { bookKey?: string }).bookKey ?? "",
    ).toLowerCase();
    if (bookKey && bookKey !== "keinfl" && bookKey !== "market") return 0;
    if (bookKey === "market") return 1;
    return 2;
  };
  return [...rows].sort((a, b) => {
    const rd = rank(a) - rank(b);
    if (rd !== 0) return rd;
    return String(a.commenceTime ?? a.time ?? "").localeCompare(
      String(b.commenceTime ?? b.time ?? ""),
    );
  });
}

/**
 * Prefer Odds API open/best/book when the same game+market is present.
 * Keeps fair-line KEI and fills any games Odds doesn't cover.
 */
export function overlayOddsOntoFairLineRows(
  fairRows: EdgeBoardRow[],
  oddsRows: EdgeBoardRow[],
): EdgeBoardRow[] {
  if (!oddsRows.length) return fairRows;

  const byKey = new Map<string, EdgeBoardRow>();
  for (const row of fairRows) {
    const game = String(row.game ?? "");
    const market = String(row.market ?? "");
    for (const gk of nflEdgeBoardMatchKeys(game)) {
      byKey.set(`${gk}|${market}`, row);
    }
  }

  for (const odds of oddsRows) {
    const game = String(odds.game ?? "");
    const market = String(odds.market ?? "");
    if (!game || !market) continue;
    let target: EdgeBoardRow | undefined;
    for (const gk of nflEdgeBoardMatchKeys(game)) {
      target = byKey.get(`${gk}|${market}`);
      if (target) break;
    }
    if (!target) continue;
    const src = odds as EdgeBoardRow & {
      bookKey?: string;
      openJuice?: string;
      openJuiceHome?: string;
      bestJuice?: string;
      bestJuiceHome?: string;
      kickoffDate?: string;
      kickoffTime?: string;
      linesAsOf?: string;
      period?: string | null;
      oddsMarketKey?: string;
      /** True open from first capture — rare on Odds API path. */
      openIsImmutable?: boolean;
    };
    const tgt = target as EdgeBoardRow & {
      open?: string;
      best?: string;
      book?: string;
      bookKey?: string;
      openJuice?: string;
      openJuiceHome?: string;
      bestJuice?: string;
      bestJuiceHome?: string;
      kickoffDate?: string;
      kickoffTime?: string;
      linesAsOf?: string;
      period?: string | null;
      oddsMarketKey?: string;
    };
    // Current line moves with odds. Never overwrite a set Open with live books
    // (Odds API "open" is preferred-book current, not first-captured open).
    // Reject non-book shapes (3.8 / 2.4) — do not paint or copy into Action.
    const overlayKind = market === "Total" ? "total" : "spread";
    if (
      odds.best &&
      isPlausibleNflCurrentDisplay(String(odds.best), overlayKind)
    ) {
      // Odds API edge-board rows historically use away-spread labels.
      // Paint home-team sign on this board (R-E1).
      if (overlayKind === "spread") {
        const home = parseAwaySpreadLabelToHome(String(odds.best));
        tgt.best = home != null ? formatT4SpreadLine(home) : String(odds.best);
      } else {
        const totalN = toFiniteNumber(odds.best);
        tgt.best = totalN != null ? formatT4TotalLine(totalN) : odds.best;
      }
      if (odds.book) tgt.book = odds.book;
      if (src.bookKey) tgt.bookKey = src.bookKey;
      if (src.bestJuice) tgt.bestJuice = src.bestJuice;
      if (src.bestJuiceHome) tgt.bestJuiceHome = src.bestJuiceHome;
    } else if (
      tgt.best &&
      !isPlausibleNflCurrentDisplay(String(tgt.best), overlayKind)
    ) {
      tgt.best = undefined;
    }
    // Fill Open only when missing AND the odds row marks a true immutable open.
    if (!tgt.open && src.openIsImmutable && odds.open) {
      tgt.open =
        overlayKind === "spread"
          ? (() => {
              const home = parseAwaySpreadLabelToHome(String(odds.open));
              return home != null ? formatT4SpreadLine(home) : odds.open;
            })()
          : odds.open;
      if (src.openJuice) tgt.openJuice = src.openJuice;
      if (src.openJuiceHome) tgt.openJuiceHome = src.openJuiceHome;
    }
    // Canonical pack already stamped kickoff on fair-line rows. Odds commence
    // (often 8:15 vs official 8:20) must not overwrite display clock.
    // Prices only — leave time / commenceTime / kickoffDate / kickoffTime alone.
    // Never copy invent-now clocks from odds overlay onto fair-line rows.
    const overlayAsOf = sanitizeMarketCaptureIso(src.linesAsOf);
    if (overlayAsOf && !tgt.linesAsOf) tgt.linesAsOf = overlayAsOf;
    // Q.period / Odds key travel with the decision quote (T stays on fair-line).
    if (src.period) tgt.period = src.period;
    if (src.oddsMarketKey) tgt.oddsMarketKey = src.oddsMarketKey;
  }

  // Do not append odds-only extras (PRE noise, unmatched books). NFL board is
  // fair-line / KEINFL-backed; Odds overlays prices onto those rows only.
  // Current may land here while server decision still has Mkt — → recompute Action.
  return syncEdgeBoardActionsWithCurrent(fairRows);
}
