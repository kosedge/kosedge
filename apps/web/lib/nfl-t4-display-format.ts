/**
 * Shared Target #4 display formatter (KE-T4-DISPLAY-CONTRACT-v1).
 *
 * NFL KEI Lines card and Edge Board both format market fields through this
 * module. Raw probabilities stay unrounded in the payload; display rounding
 * (Hamilton / largest-remainder) happens here only (R-D3, R-E4).
 */

export const T4_CONTRACT_VERSION = "KE-T4-DISPLAY-CONTRACT-v1";
export const T4_JOINT_DISTRIBUTION_VERSION = "KE-T4-JOINT-R1";
export const T4_FAIR_ML_LABEL = "Fair ML · ties excluded";
export const T4_FAIR_SPREAD_DEFINITION = "negative_lower_median_margin";
export const T4_FAIR_TOTAL_DEFINITION = "expected_total_mean";
export const T4_SPREAD_SIGN_CONVENTION = "home_team";
export const T4_CONSENSUS_LABEL = "consensus";
export const T4_VENUE_NEUTRAL = "neutral";
export const T4_VENUE_HOME = "home";
export const T4_VENUE_UNKNOWN = "unknown";
export const T4_BOOK_DISPLAY: Record<string, string> = {
  draftkings: "DraftKings",
  fanduel: "FanDuel",
};

export type T4VenueStatus = "neutral" | "home" | "unknown";

export type T4MoneylineProbs = {
  home_win: number;
  tie: number;
  away_win: number;
};

export type T4FairMoneyline = {
  home: number | null;
  away: number | null;
  label: string;
  even: boolean;
};

export type T4MarketSpread = {
  home_line: number | null;
  source: string | null;
  is_consensus: boolean;
  is_quarter_point_consensus: boolean;
  line_status?: string;
  book?: string | null;
  book_display?: string | null;
  n_books?: number | null;
};

export type T4MarketTotal = {
  line: number | null;
  source: string | null;
  is_consensus: boolean;
  is_quarter_point_consensus: boolean;
  line_status?: string;
  book?: string | null;
  book_display?: string | null;
  n_books?: number | null;
};

export type T4SpreadOutcomeProbs = {
  home_cover: number | null;
  push: number | null;
  away_cover: number | null;
  line_status: string;
  display_pct?: { home_cover: number; push: number; away_cover: number };
};

export type T4TotalOutcomeProbs = {
  over: number | null;
  push: number | null;
  under: number | null;
  line_status: string;
  display_pct?: { over: number; push: number; under: number };
};

export type T4DisplayContract = {
  contract_version: string;
  joint_distribution_version: string;
  joint_table_sha256: string;
  game_id: string;
  home_team: string;
  away_team: string;
  neutral_site: boolean | null;
  venue_status: T4VenueStatus;
  spread_sign_convention: string;
  fair_home_spread: number;
  fair_spread_definition: string;
  expected_margin_mean: number;
  fair_total: number;
  fair_total_definition: string;
  expected_total_mean: number;
  median_total?: number;
  moneyline_probs: T4MoneylineProbs;
  moneyline_probs_display_pct?: {
    home_win: number;
    tie: number;
    away_win: number;
  };
  moneyline_probs_no_tie: { home: number; away: number };
  moneyline_probs_no_tie_display_pct?: { home: number; away: number };
  fair_moneyline: T4FairMoneyline;
  market_spread: T4MarketSpread;
  spread_outcome_probs: T4SpreadOutcomeProbs;
  market_total: T4MarketTotal;
  total_outcome_probs: T4TotalOutcomeProbs;
};

export type T4FormattedStrings = {
  fairSpread: string;
  fairTotal: string;
  expectedMarginMean: string;
  expectedTotalMean: string;
  marketSpread: string;
  marketTotal: string;
  marketSpreadConsensusLabel: string | null;
  marketTotalConsensusLabel: string | null;
  winTieAway: string;
  winNoTie: string;
  fairMl: string;
  fairMlLabel: string;
  spreadOutcomes: string;
  totalOutcomes: string;
};

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** Trim trailing zeros only when the numeric value is unchanged (R-E2). */
export function formatLineNumber(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  if (Object.is(rounded, -0) || rounded === 0) return "0";
  return rounded.toFixed(2).replace(/\.?0+$/, "");
}

/**
 * Home-team spread sign. Negative = home favoured. Pick'em is PK.
 * Up to 2 decimal places so quarter-points (.25 / .75) survive.
 */
export function formatT4SpreadLine(value: number | null | undefined): string {
  if (!isFiniteNumber(value)) return "—";
  const rounded = Math.round(value * 100) / 100;
  if (Object.is(rounded, -0) || rounded === 0) return "PK";
  const body = formatLineNumber(Math.abs(rounded));
  return rounded > 0 ? `+${body}` : `-${body}`;
}

export function formatT4TotalLine(value: number | null | undefined): string {
  if (!isFiniteNumber(value)) return "—";
  return formatLineNumber(value);
}

export function formatT4AmericanOdds(value: number | null | undefined): string {
  if (!isFiniteNumber(value)) return "—";
  const n = Math.round(value);
  return n > 0 ? `+${n}` : String(n);
}

export function roundHalfAwayFromZero(value: number): number {
  if (value >= 0) return Math.floor(value + 0.5);
  return Math.ceil(value - 0.5);
}

export function americanMlFromShare(p: number): number {
  if (p > 0.5) return roundHalfAwayFromZero((-100 * p) / (1 - p));
  if (p < 0.5) return roundHalfAwayFromZero((100 * (1 - p)) / p);
  return 100;
}

/**
 * Fair ML · ties excluded (R-C3 / R-C4). Even / Even only when both unrounded
 * conditional shares are exact 0.5. Unequal shares that round to ±100 clamp
 * to ±101 with the proper sign.
 */
export function fairMoneylinesFromNoTieShares(
  pHome: number,
  pAway: number,
): T4FairMoneyline {
  const even = pHome === 0.5 && pAway === 0.5;
  if (even) {
    return {
      home: null,
      away: null,
      label: T4_FAIR_ML_LABEL,
      even: true,
    };
  }
  const one = (p: number): number => {
    const ml = americanMlFromShare(p);
    if (Math.abs(ml) === 100) return p > 0.5 ? -101 : 101;
    return ml;
  };
  return {
    home: one(pHome),
    away: one(pAway),
    label: T4_FAIR_ML_LABEL,
    even: false,
  };
}

export function formatT4FairMlPair(ml: T4FairMoneyline): string {
  if (ml.even) return "Even / Even";
  return `H ${formatT4AmericanOdds(ml.home)} / A ${formatT4AmericanOdds(ml.away)}`;
}

/**
 * Largest-remainder (Hamilton) rounding to 0.1% so displayed groups sum to
 * 100.0%. Ties in remainder broken by fixed group order (R-E4).
 */
export function hamiltonRoundPct(
  probs: number[],
  keys: readonly string[],
  units = 1000,
): Record<string, number> {
  if (probs.length !== keys.length) {
    throw new Error("hamiltonRoundPct: probs and keys length mismatch");
  }
  const q = probs.map((p) => units * p);
  const floors = q.map((x) => Math.floor(x + 1e-12));
  const remaining = units - floors.reduce((a, b) => a + b, 0);
  const order = floors.map((_, i) => i);
  order.sort((a, b) => {
    const fa = q[a]! - floors[a]!;
    const fb = q[b]! - floors[b]!;
    if (fb !== fa) return fb - fa;
    return a - b;
  });
  const extra = floors.map(() => 0);
  for (let k = 0; k < Math.max(0, remaining); k++) {
    extra[order[k]!] = 1;
  }
  const scale = 100 / units;
  const out: Record<string, number> = {};
  keys.forEach((key, i) => {
    out[key] = (floors[i]! + extra[i]!) * scale;
  });
  return out;
}

export function formatPctTenths(value: number): string {
  return `${value.toFixed(1)}%`;
}

export function formatWinTieAway(displayPct: {
  home_win: number;
  tie: number;
  away_win: number;
}): string {
  return `${formatPctTenths(displayPct.home_win)} / tie ${formatPctTenths(displayPct.tie)} / ${formatPctTenths(displayPct.away_win)}`;
}

export function formatNoTiePair(displayPct: {
  home: number;
  away: number;
}): string {
  return `${formatPctTenths(displayPct.home)} / ${formatPctTenths(displayPct.away)}`;
}

export function formatSpreadOutcomes(displayPct: {
  home_cover: number;
  push: number;
  away_cover: number;
}): string {
  return `cover ${formatPctTenths(displayPct.home_cover)} / push ${formatPctTenths(displayPct.push)} / away ${formatPctTenths(displayPct.away_cover)}`;
}

export function formatTotalOutcomes(displayPct: {
  over: number;
  push: number;
  under: number;
}): string {
  return `over ${formatPctTenths(displayPct.over)} / push ${formatPctTenths(displayPct.push)} / under ${formatPctTenths(displayPct.under)}`;
}

export function consensusLabel(
  meta:
    | {
        is_consensus?: boolean;
        is_quarter_point_consensus?: boolean;
      }
    | null
    | undefined,
): string | null {
  if (!meta) return null;
  if (meta.is_consensus || meta.is_quarter_point_consensus) {
    return T4_CONSENSUS_LABEL;
  }
  return null;
}

export function bookDisplayName(
  slug: string | null | undefined,
): string | null {
  if (!slug) return null;
  const key = slug.trim().toLowerCase();
  if (!key) return null;
  return T4_BOOK_DISPLAY[key] ?? slug.trim();
}

/** Consensus only for multi-book averages; otherwise the named book. */
export function marketLineAttributionLabel(
  meta:
    | {
        is_consensus?: boolean;
        is_quarter_point_consensus?: boolean;
        source?: string | null;
        book?: string | null;
        book_display?: string | null;
      }
    | null
    | undefined,
): string | null {
  if (!meta) return null;
  const consensus = consensusLabel(meta);
  if (consensus) return consensus;
  if (meta.source === "book") {
    return meta.book_display || bookDisplayName(meta.book);
  }
  return null;
}

export function t4VenueStatus(contract: {
  venue_status?: string | null;
  neutral_site?: boolean | null;
}): T4VenueStatus {
  const raw = contract.venue_status;
  if (
    raw === T4_VENUE_NEUTRAL ||
    raw === T4_VENUE_HOME ||
    raw === T4_VENUE_UNKNOWN
  ) {
    return raw;
  }
  if (contract.neutral_site === true) return T4_VENUE_NEUTRAL;
  if (contract.neutral_site === false) return T4_VENUE_HOME;
  return T4_VENUE_UNKNOWN;
}

export function displayPctMoneyline(raw: T4MoneylineProbs): {
  home_win: number;
  tie: number;
  away_win: number;
} {
  const rounded = hamiltonRoundPct(
    [raw.home_win, raw.tie, raw.away_win],
    ["home_win", "tie", "away_win"],
  );
  return {
    home_win: rounded.home_win!,
    tie: rounded.tie!,
    away_win: rounded.away_win!,
  };
}

export function displayPctNoTie(raw: { home: number; away: number }): {
  home: number;
  away: number;
} {
  const rounded = hamiltonRoundPct([raw.home, raw.away], ["home", "away"]);
  return { home: rounded.home!, away: rounded.away! };
}

export function displayPctSpread(raw: {
  home_cover: number;
  push: number;
  away_cover: number;
}): { home_cover: number; push: number; away_cover: number } {
  const rounded = hamiltonRoundPct(
    [raw.home_cover, raw.push, raw.away_cover],
    ["home_cover", "push", "away_cover"],
  );
  return {
    home_cover: rounded.home_cover!,
    push: rounded.push!,
    away_cover: rounded.away_cover!,
  };
}

export function displayPctTotal(raw: {
  over: number;
  push: number;
  under: number;
}): { over: number; push: number; under: number } {
  const rounded = hamiltonRoundPct(
    [raw.over, raw.push, raw.under],
    ["over", "push", "under"],
  );
  return {
    over: rounded.over!,
    push: rounded.push!,
    under: rounded.under!,
  };
}

function meanLabel(value: number, kind: "margin" | "total"): string {
  const body =
    kind === "total" ? formatT4TotalLine(value) : formatLineNumber(value);
  const signed =
    kind === "margin" && value > 0 ? `+${body}` : value === 0 ? "0" : body;
  return `${signed} (mean)`;
}

/**
 * One formatted-string set for both the NFL card and the Edge Board (R-D4).
 */
export function formatT4Display(
  contract: T4DisplayContract,
): T4FormattedStrings {
  const mlPct =
    contract.moneyline_probs_display_pct ??
    displayPctMoneyline(contract.moneyline_probs);
  const noTiePct =
    contract.moneyline_probs_no_tie_display_pct ??
    displayPctNoTie(contract.moneyline_probs_no_tie);
  const spreadOut =
    contract.spread_outcome_probs.line_status === "stated" &&
    contract.spread_outcome_probs.home_cover != null &&
    contract.spread_outcome_probs.push != null &&
    contract.spread_outcome_probs.away_cover != null
      ? formatSpreadOutcomes(
          contract.spread_outcome_probs.display_pct ??
            displayPctSpread({
              home_cover: contract.spread_outcome_probs.home_cover,
              push: contract.spread_outcome_probs.push,
              away_cover: contract.spread_outcome_probs.away_cover,
            }),
        )
      : "—";
  const totalOut =
    contract.total_outcome_probs.line_status === "stated" &&
    contract.total_outcome_probs.over != null &&
    contract.total_outcome_probs.push != null &&
    contract.total_outcome_probs.under != null
      ? formatTotalOutcomes(
          contract.total_outcome_probs.display_pct ??
            displayPctTotal({
              over: contract.total_outcome_probs.over,
              push: contract.total_outcome_probs.push,
              under: contract.total_outcome_probs.under,
            }),
        )
      : "—";

  const mktSpreadLabel = marketLineAttributionLabel(contract.market_spread);
  const mktTotalLabel = marketLineAttributionLabel(contract.market_total);

  return {
    fairSpread: formatT4SpreadLine(contract.fair_home_spread),
    fairTotal: formatT4TotalLine(contract.fair_total),
    expectedMarginMean: meanLabel(contract.expected_margin_mean, "margin"),
    expectedTotalMean: meanLabel(contract.expected_total_mean, "total"),
    marketSpread: formatT4SpreadLine(contract.market_spread.home_line),
    marketTotal: formatT4TotalLine(contract.market_total.line),
    marketSpreadConsensusLabel: mktSpreadLabel,
    marketTotalConsensusLabel: mktTotalLabel,
    winTieAway: formatWinTieAway(mlPct),
    winNoTie: formatNoTiePair(noTiePct),
    fairMl: formatT4FairMlPair(contract.fair_moneyline),
    fairMlLabel: T4_FAIR_ML_LABEL,
    spreadOutcomes: spreadOut,
    totalOutcomes: totalOut,
  };
}

export function formatMarketSpreadWithConsensus(
  formatted: T4FormattedStrings,
): string {
  if (formatted.marketSpread === "—") return "—";
  return formatted.marketSpreadConsensusLabel
    ? `${formatted.marketSpread} ${formatted.marketSpreadConsensusLabel}`
    : formatted.marketSpread;
}

export function formatMarketTotalWithConsensus(
  formatted: T4FormattedStrings,
): string {
  if (formatted.marketTotal === "—") return "—";
  return formatted.marketTotalConsensusLabel
    ? `${formatted.marketTotal} ${formatted.marketTotalConsensusLabel}`
    : formatted.marketTotal;
}

/** Card + Edge Board HTML snapshot (internal/local render evidence). */
export function renderT4CardHtml(
  contract: T4DisplayContract,
  formatted: T4FormattedStrings = formatT4Display(contract),
): string {
  const matchup = `${contract.away_team} @ ${contract.home_team}`;
  const venue = t4VenueStatus(contract);
  const siteAttr =
    venue === T4_VENUE_UNKNOWN ? "" : ` data-site="${escapeHtml(venue)}"`;
  return `<article class="t4-kei-card" data-game-id="${escapeHtml(contract.game_id)}" data-contract="${escapeHtml(contract.contract_version)}" data-joint="${escapeHtml(contract.joint_distribution_version)}"${siteAttr}>
  <h3>${escapeHtml(matchup)}</h3>
  <dl>
    <dt>Fair spread</dt><dd data-field="fair-spread">${escapeHtml(formatted.fairSpread)}</dd>
    <dt>Expected margin</dt><dd data-field="expected-margin">${escapeHtml(formatted.expectedMarginMean)}</dd>
    <dt>Fair total</dt><dd data-field="fair-total">${escapeHtml(formatted.fairTotal)}</dd>
    <dt>Expected total</dt><dd data-field="expected-total">${escapeHtml(formatted.expectedTotalMean)}</dd>
    <dt>${escapeHtml(formatted.fairMlLabel)}</dt><dd data-field="fair-ml">${escapeHtml(formatted.fairMl)}</dd>
    <dt>Win probs</dt><dd data-field="win-probs">${escapeHtml(formatted.winTieAway)}</dd>
    <dt>Market spread</dt><dd data-field="market-spread">${escapeHtml(formatMarketSpreadWithConsensus(formatted))}</dd>
    <dt>Spread outcomes</dt><dd data-field="spread-outcomes">${escapeHtml(formatted.spreadOutcomes)}</dd>
    <dt>Market total</dt><dd data-field="market-total">${escapeHtml(formatMarketTotalWithConsensus(formatted))}</dd>
    <dt>Total outcomes</dt><dd data-field="total-outcomes">${escapeHtml(formatted.totalOutcomes)}</dd>
  </dl>
</article>`;
}

export function renderT4EdgeBoardHtml(
  contract: T4DisplayContract,
  formatted: T4FormattedStrings = formatT4Display(contract),
): string {
  const matchup = `${contract.away_team} @ ${contract.home_team}`;
  return `<table class="t4-edge-board" data-game-id="${escapeHtml(contract.game_id)}" data-spread-sign="${escapeHtml(contract.spread_sign_convention)}">
  <caption>${escapeHtml(matchup)}</caption>
  <thead><tr><th>Market</th><th>KEI</th><th>Current</th><th>Outcomes</th></tr></thead>
  <tbody>
    <tr data-market="spread">
      <td>Spread</td>
      <td data-field="kei-spread">${escapeHtml(formatted.fairSpread)}</td>
      <td data-field="best-spread">${escapeHtml(formatMarketSpreadWithConsensus(formatted))}</td>
      <td data-field="spread-outcomes">${escapeHtml(formatted.spreadOutcomes)}</td>
    </tr>
    <tr data-market="total">
      <td>Total</td>
      <td data-field="kei-total">${escapeHtml(formatted.fairTotal)}</td>
      <td data-field="best-total">${escapeHtml(formatMarketTotalWithConsensus(formatted))}</td>
      <td data-field="total-outcomes">${escapeHtml(formatted.totalOutcomes)}</td>
    </tr>
    <tr data-market="moneyline">
      <td>Moneyline</td>
      <td data-field="fair-ml">${escapeHtml(formatted.fairMl)}</td>
      <td data-field="fair-ml-label">${escapeHtml(formatted.fairMlLabel)}</td>
      <td data-field="win-probs">${escapeHtml(formatted.winTieAway)}</td>
    </tr>
  </tbody>
</table>`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function bool(value: unknown): boolean {
  return value === true;
}

function optionalBool(value: unknown): boolean | null {
  if (value === true) return true;
  if (value === false) return false;
  return null;
}

/** Parse API snake_case or camelCase display_contract without mixing sources. */
export function parseT4DisplayContract(raw: unknown): T4DisplayContract | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const fairSpread = num(o.fair_home_spread ?? o.fairHomeSpread);
  const fairTotal = num(o.fair_total ?? o.fairTotal);
  const expectedMargin = num(o.expected_margin_mean ?? o.expectedMarginMean);
  const expectedTotal = num(o.expected_total_mean ?? o.expectedTotalMean);
  const mlRaw = (o.moneyline_probs ?? o.moneylineProbs) as
    | Record<string, unknown>
    | undefined;
  const noTie = (o.moneyline_probs_no_tie ?? o.moneylineProbsNoTie) as
    | Record<string, unknown>
    | undefined;
  const fairMl = (o.fair_moneyline ?? o.fairMoneyline) as
    | Record<string, unknown>
    | undefined;
  const marketSpread = (o.market_spread ?? o.marketSpread) as
    | Record<string, unknown>
    | undefined;
  const marketTotal = (o.market_total ?? o.marketTotal) as
    | Record<string, unknown>
    | undefined;
  const spreadOut = (o.spread_outcome_probs ?? o.spreadOutcomeProbs) as
    | Record<string, unknown>
    | undefined;
  const totalOut = (o.total_outcome_probs ?? o.totalOutcomeProbs) as
    | Record<string, unknown>
    | undefined;
  if (
    fairSpread == null ||
    fairTotal == null ||
    expectedMargin == null ||
    expectedTotal == null ||
    !mlRaw ||
    !noTie ||
    !fairMl
  ) {
    return null;
  }
  const homeWin = num(mlRaw.home_win ?? mlRaw.homeWin);
  const tie = num(mlRaw.tie);
  const awayWin = num(mlRaw.away_win ?? mlRaw.awayWin);
  const homeNoTie = num(noTie.home);
  const awayNoTie = num(noTie.away);
  if (
    homeWin == null ||
    tie == null ||
    awayWin == null ||
    homeNoTie == null ||
    awayNoTie == null
  ) {
    return null;
  }
  return {
    contract_version:
      str(o.contract_version ?? o.contractVersion) ?? T4_CONTRACT_VERSION,
    joint_distribution_version:
      str(o.joint_distribution_version ?? o.jointDistributionVersion) ??
      T4_JOINT_DISTRIBUTION_VERSION,
    joint_table_sha256: str(o.joint_table_sha256 ?? o.jointTableSha256) ?? "",
    game_id: str(o.game_id ?? o.gameId) ?? "",
    home_team: str(o.home_team ?? o.homeTeam) ?? "",
    away_team: str(o.away_team ?? o.awayTeam) ?? "",
    neutral_site: optionalBool(o.neutral_site ?? o.neutralSite),
    venue_status: t4VenueStatus({
      venue_status: str(o.venue_status ?? o.venueStatus),
      neutral_site: optionalBool(o.neutral_site ?? o.neutralSite),
    }),
    spread_sign_convention:
      str(o.spread_sign_convention ?? o.spreadSignConvention) ??
      T4_SPREAD_SIGN_CONVENTION,
    fair_home_spread: fairSpread,
    fair_spread_definition:
      str(o.fair_spread_definition ?? o.fairSpreadDefinition) ??
      T4_FAIR_SPREAD_DEFINITION,
    expected_margin_mean: expectedMargin,
    fair_total: fairTotal,
    fair_total_definition:
      str(o.fair_total_definition ?? o.fairTotalDefinition) ??
      T4_FAIR_TOTAL_DEFINITION,
    expected_total_mean: expectedTotal,
    median_total: num(o.median_total ?? o.medianTotal) ?? undefined,
    moneyline_probs: { home_win: homeWin, tie, away_win: awayWin },
    moneyline_probs_no_tie: { home: homeNoTie, away: awayNoTie },
    fair_moneyline: {
      home: num(fairMl.home),
      away: num(fairMl.away),
      label: str(fairMl.label) ?? T4_FAIR_ML_LABEL,
      even: bool(fairMl.even),
    },
    market_spread: {
      home_line: num(marketSpread?.home_line ?? marketSpread?.homeLine),
      source: str(marketSpread?.source),
      is_consensus: bool(
        marketSpread?.is_consensus ?? marketSpread?.isConsensus,
      ),
      is_quarter_point_consensus: bool(
        marketSpread?.is_quarter_point_consensus ??
          marketSpread?.isQuarterPointConsensus,
      ),
      line_status:
        str(marketSpread?.line_status ?? marketSpread?.lineStatus) ?? undefined,
      book: str(marketSpread?.book),
      book_display: str(
        marketSpread?.book_display ?? marketSpread?.bookDisplay,
      ),
      n_books: num(marketSpread?.n_books ?? marketSpread?.nBooks),
    },
    spread_outcome_probs: {
      home_cover: num(spreadOut?.home_cover ?? spreadOut?.homeCover),
      push: num(spreadOut?.push),
      away_cover: num(spreadOut?.away_cover ?? spreadOut?.awayCover),
      line_status:
        str(spreadOut?.line_status ?? spreadOut?.lineStatus) ??
        "no_stated_line",
    },
    market_total: {
      line: num(marketTotal?.line),
      source: str(marketTotal?.source),
      is_consensus: bool(marketTotal?.is_consensus ?? marketTotal?.isConsensus),
      is_quarter_point_consensus: bool(
        marketTotal?.is_quarter_point_consensus ??
          marketTotal?.isQuarterPointConsensus,
      ),
      line_status:
        str(marketTotal?.line_status ?? marketTotal?.lineStatus) ?? undefined,
      book: str(marketTotal?.book),
      book_display: str(marketTotal?.book_display ?? marketTotal?.bookDisplay),
      n_books: num(marketTotal?.n_books ?? marketTotal?.nBooks),
    },
    total_outcome_probs: {
      over: num(totalOut?.over),
      push: num(totalOut?.push),
      under: num(totalOut?.under),
      line_status:
        str(totalOut?.line_status ?? totalOut?.lineStatus) ?? "no_stated_line",
    },
  };
}
