/**
 * Target #4 display/API contract — T-05, T-06, T-09…T-13, T-15 (web).
 */
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  T4_CONTRACT_VERSION,
  T4_FAIR_ML_LABEL,
  T4_JOINT_DISTRIBUTION_VERSION,
  displayPctMoneyline,
  fairMoneylinesFromNoTieShares,
  formatMarketSpreadWithConsensus,
  formatMarketTotalWithConsensus,
  formatT4Display,
  formatT4FairMlPair,
  formatT4SpreadLine,
  formatT4TotalLine,
  hamiltonRoundPct,
  parseT4DisplayContract,
  renderT4CardHtml,
  renderT4EdgeBoardHtml,
  t4VenueStatus,
  type T4DisplayContract,
  type T4VenueStatus,
} from "@/lib/nfl-t4-display-format";
import {
  isNflFairLinesCustomerSurfaceClosed,
  NFL_EDGE_BOARD_PUBLIC_ENABLED,
  NFL_FAIR_LINES_PUBLIC_ML_ENABLED,
  NFL_FAIR_LINES_PUBLIC_SPREAD_ENABLED,
  NFL_FAIR_LINES_PUBLIC_TOTAL_ENABLED,
} from "@/lib/cfb-edge-board-public";
import { fairLinesToEdgeBoardRows } from "@/lib/nfl-edge-board-from-fair-lines";
import type { NflFairLineRow } from "@/lib/nfl-fair-lines";

const repoRoot = path.join(__dirname, "../../../..");
const fixturePath = path.join(
  repoRoot,
  "data/ops/target4-display-contract-r1/target4_joint_display_by_game_2024_dev.csv",
);
const renderedDir = path.join(
  repoRoot,
  "data/ops/target4-display-contract-r1/rendered",
);

const FRESH_29 = [
  "2024_18_BUF_NE",
  "2024_18_CAR_ATL",
  "2024_18_CHI_GB",
  "2024_18_CIN_PIT",
  "2024_18_CLE_BAL",
  "2024_18_HOU_TEN",
  "2024_18_JAX_IND",
  "2024_18_KC_DEN",
  "2024_18_LAC_LV",
  "2024_18_MIA_NYJ",
  "2024_18_MIN_DET",
  "2024_18_NO_TB",
  "2024_18_NYG_PHI",
  "2024_18_SEA_LA",
  "2024_18_SF_ARI",
  "2024_18_WAS_DAL",
  "2024_19_DEN_BUF",
  "2024_19_GB_PHI",
  "2024_19_LAC_HOU",
  "2024_19_MIN_LA",
  "2024_19_PIT_BAL",
  "2024_19_WAS_TB",
  "2024_20_BAL_BUF",
  "2024_20_HOU_KC",
  "2024_20_LA_PHI",
  "2024_20_WAS_DET",
  "2024_21_BUF_KC",
  "2024_21_WAS_PHI",
  "2024_22_KC_PHI",
];

const QUARTER_SPREAD = [
  "2024_06_JAX_CHI",
  "2024_07_KC_SF",
  "2024_10_NYG_CAR",
  "2024_11_KC_BUF",
  "2024_18_BUF_NE",
  "2024_18_CIN_PIT",
  "2024_18_HOU_TEN",
  "2024_18_KC_DEN",
  "2024_18_MIA_NYJ",
  "2024_18_NYG_PHI",
  "2024_18_SF_ARI",
  "2024_20_LA_PHI",
  "2024_21_WAS_PHI",
];

const NEUTRAL = [
  "2024_06_JAX_CHI",
  "2024_07_NE_JAX",
  "2024_10_NYG_CAR",
  "2024_19_MIN_LA",
  "2024_22_KC_PHI",
];

function parseCsv(file: string): Record<string, string>[] {
  const text = readFileSync(file, "utf8");
  const lines = text.split(/\r?\n/).filter((l) => l.length > 0);
  const headers = splitCsvLine(lines[0]!);
  return lines.slice(1).map((line) => {
    const cells = splitCsvLine(line);
    const row: Record<string, string> = {};
    headers.forEach((h, i) => {
      row[h] = cells[i] ?? "";
    });
    return row;
  });
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function num(raw: string): number | null {
  const t = raw.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

function isTrue(raw: string): boolean {
  return raw.trim().toLowerCase() === "true";
}

function splitBookKeys(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.replace(/;/g, ",").split(",")) {
    const key = part.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(key);
  }
  return out;
}

function bookDisplay(slug: string | null): string | null {
  if (!slug) return null;
  if (slug === "draftkings") return "DraftKings";
  if (slug === "fanduel") return "FanDuel";
  return slug;
}

function venueFromFixture(row: Record<string, string>): {
  neutral_site: boolean | null;
  venue_status: T4VenueStatus;
} {
  const loc = (row.location || "").trim().toLowerCase();
  if (isTrue(row.neutral_site) || loc === "neutral" || loc === "n") {
    return { neutral_site: true, venue_status: "neutral" };
  }
  if (
    row.neutral_site.trim().toLowerCase() === "false" ||
    loc === "home" ||
    loc === "h"
  ) {
    return { neutral_site: false, venue_status: "home" };
  }
  return { neutral_site: null, venue_status: "unknown" };
}

function marketMeta(
  line: number | null,
  booksRaw: string,
  isQtr: boolean,
): T4DisplayContract["market_spread"] {
  const keys = splitBookKeys(booksRaw);
  const nBooks = keys.length;
  const isConsensus = line != null && nBooks > 1;
  const book = !isConsensus && nBooks === 1 ? keys[0]! : null;
  return {
    home_line: line,
    source:
      line == null
        ? null
        : isConsensus
          ? "market_consensus"
          : nBooks === 1
            ? "book"
            : "market",
    is_consensus: isConsensus,
    is_quarter_point_consensus: Boolean(isConsensus && isQtr),
    line_status: line == null ? "no_stated_line" : "stated",
    book,
    book_display: bookDisplay(book),
    n_books: nBooks || null,
  };
}

function isQuarter(line: number | null): boolean {
  if (line == null) return false;
  const frac = Math.abs(line) % 1;
  return Math.abs(frac - 0.25) < 1e-9 || Math.abs(frac - 0.75) < 1e-9;
}

function contractFromFixture(row: Record<string, string>): T4DisplayContract {
  const homeWin = Number(row.p_home_win_uncond);
  const tie = Number(row.p_tie);
  const awayWin = Number(row.p_away_win_uncond);
  const homeNoTie = Number(row.p_home_cond_no_tie);
  const awayNoTie = Number(row.p_away_cond_no_tie);
  const statedSpread = num(row.spreads_PTV_line);
  const statedTotal = num(row.totals_PTV_line);
  const fairMl = fairMoneylinesFromNoTieShares(homeNoTie, awayNoTie);
  const spreadQtr = isQuarter(statedSpread);
  const totalQtr = isQuarter(statedTotal);
  const venue = venueFromFixture(row);
  const spreadMeta = marketMeta(
    statedSpread,
    row.spreads_PTV_books || "",
    spreadQtr,
  );
  const totalMeta = marketMeta(
    statedTotal,
    row.totals_PTV_books || "",
    totalQtr,
  );
  return {
    contract_version: T4_CONTRACT_VERSION,
    joint_distribution_version: T4_JOINT_DISTRIBUTION_VERSION,
    joint_table_sha256: "fixture",
    game_id: row.game_id,
    home_team: row.home_team,
    away_team: row.away_team,
    neutral_site: venue.neutral_site,
    venue_status: venue.venue_status,
    spread_sign_convention: "home_team",
    fair_home_spread: Number(row.fair_home_spread_median),
    fair_spread_definition: "negative_lower_median_margin",
    expected_margin_mean: Number(row.E_margin),
    fair_total: Number(row.E_total),
    fair_total_definition: "expected_total_mean",
    expected_total_mean: Number(row.E_total),
    moneyline_probs: { home_win: homeWin, tie, away_win: awayWin },
    moneyline_probs_no_tie: { home: homeNoTie, away: awayNoTie },
    fair_moneyline: fairMl,
    market_spread: spreadMeta,
    spread_outcome_probs: {
      home_cover: num(row.spreads_PTV_cover),
      push: num(row.spreads_PTV_push),
      away_cover: num(row.spreads_PTV_loss),
      line_status: statedSpread == null ? "no_stated_line" : "stated",
    },
    market_total: {
      line: totalMeta.home_line,
      source: totalMeta.source,
      is_consensus: totalMeta.is_consensus,
      is_quarter_point_consensus: totalMeta.is_quarter_point_consensus,
      line_status: totalMeta.line_status,
      book: totalMeta.book,
      book_display: totalMeta.book_display,
      n_books: totalMeta.n_books,
    },
    total_outcome_probs: {
      over: num(row.totals_PTV_over),
      push: num(row.totals_PTV_push),
      under: num(row.totals_PTV_under),
      line_status: statedTotal == null ? "no_stated_line" : "stated",
    },
  };
}

function fairLineFromContract(c: T4DisplayContract): NflFairLineRow {
  return {
    gameId: c.game_id,
    season: 2024,
    week: 1,
    seasonType: "REG",
    startTime: null,
    gameDate: null,
    homeTeam: c.home_team,
    awayTeam: c.away_team,
    homeAbbr: c.home_team,
    awayAbbr: c.away_team,
    homeWinProb: c.moneyline_probs.home_win,
    awayWinProb: c.moneyline_probs.away_win,
    spreadHome: c.fair_home_spread,
    totalMean: c.fair_total,
    fairHomeMl: c.fair_moneyline.home,
    fairAwayMl: c.fair_moneyline.away,
    handicapSpreadHome: c.fair_home_spread,
    handicapTotal: c.fair_total,
    handicapHomeWinProb: c.moneyline_probs.home_win,
    handicapAwayWinProb: c.moneyline_probs.away_win,
    handicapHomeMl: c.fair_moneyline.home,
    handicapAwayMl: c.fair_moneyline.away,
    modelSpreadHome: c.fair_home_spread,
    modelTotal: c.fair_total,
    modelHomeWinProb: c.moneyline_probs.home_win,
    modelAwayWinProb: c.moneyline_probs.away_win,
    modelHomeMl: c.fair_moneyline.home,
    modelAwayMl: c.fair_moneyline.away,
    modelEqualsKei: true,
    keiReprice: null,
    modelVersion: T4_JOINT_DISTRIBUTION_VERSION,
    simulationCount: null,
    projectionCreatedAt: null,
    marketHomeMl: null,
    marketAwayMl: null,
    marketTotal: c.market_total.line,
    marketSpreadHome: c.market_spread.home_line,
    openSpreadHome: null,
    openTotal: null,
    oddsCapturedAt: null,
    bestSpreadHome: c.market_spread.home_line,
    bestTotal: c.market_total.line,
    bestSpreadBook: c.market_spread.is_consensus ? "market" : null,
    bestTotalBook: c.market_total.is_consensus ? "market" : null,
    bestSpreadAwayJuice: null,
    bestSpreadHomeJuice: null,
    bestTotalOverJuice: null,
    bestTotalUnderJuice: null,
    dkSpreadHome: null,
    fdSpreadHome: null,
    stakeSpreadHome: c.market_spread.home_line,
    stakeSpreadBook: null,
    dkTotal: null,
    fdTotal: null,
    stakeTotal: c.market_total.line,
    stakeTotalBook: null,
    marketHomeProbNoVig: null,
    mlEdgeProb: null,
    totalEdge: null,
    spreadEdge: null,
    marketJoined: c.market_spread.home_line != null,
    publishTagSpread: "PASS",
    publishTagTotal: "PASS",
    publishTagMl: "PASS",
    decision: null,
    actionLabelSpread: null,
    actionLabelTotal: null,
    displayContract: c,
    fairMlEven: c.fair_moneyline.even,
    fairMlLabel: c.fair_moneyline.label,
    neutralSite: c.neutral_site,
  };
}

const allRows = parseCsv(fixturePath);
const eligible = allRows.filter((r) => isTrue(r.in_eligible_207));
const contracts = Object.fromEntries(
  eligible.map((r) => [r.game_id, contractFromFixture(r)]),
) as Record<string, T4DisplayContract>;

describe("T4 display contract formatter", () => {
  it("T-05: 2024_17_IND_NYG is H +102 / A -102, never Even or -100/-100", () => {
    const c = contracts["2024_17_IND_NYG"]!;
    const formatted = formatT4Display(c);
    expect(c.fair_moneyline.home).toBe(102);
    expect(c.fair_moneyline.away).toBe(-102);
    expect(c.fair_moneyline.even).toBe(false);
    expect(formatted.fairMl).toBe("H +102 / A -102");
    expect(formatted.fairMl).not.toContain("-100");
    expect(formatted.fairMlLabel).toBe(T4_FAIR_ML_LABEL);
    expect(formatted.fairSpread).toBe("+1");
  });

  it("T-06: Even / Even only for exact 0.5/0.5; else clamp ±101", () => {
    const even = fairMoneylinesFromNoTieShares(0.5, 0.5);
    expect(formatT4FairMlPair(even)).toBe("Even / Even");
    const pFav = 1.004 / 2.004;
    const clamp = fairMoneylinesFromNoTieShares(pFav, 1 - pFav);
    expect(clamp.even).toBe(false);
    expect(clamp.home).toBe(-101);
    expect(clamp.away).toBe(101);
    expect(formatT4FairMlPair(clamp)).toBe("H -101 / A +101");
  });

  it("T-07: median pick'em stays PK even when win probs are unequal", () => {
    for (const gid of [
      "2024_19_LAC_HOU",
      "2024_06_CIN_NYG",
      "2024_16_DEN_LAC",
      "2024_07_SEA_ATL",
      "2024_10_NYJ_ARI",
    ]) {
      const c = contracts[gid]!;
      const formatted = formatT4Display(c);
      expect(c.fair_home_spread).toBe(0);
      expect(formatted.fairSpread).toBe("PK");
      expect(c.moneyline_probs_no_tie.home).not.toBe(
        c.moneyline_probs_no_tie.away,
      );
    }
  });

  it("T-09: quarter-point consensus keeps 2 decimals and consensus label", () => {
    expect(QUARTER_SPREAD).toHaveLength(13);
    for (const gid of QUARTER_SPREAD) {
      const c = contracts[gid]!;
      const formatted = formatT4Display(c);
      const line = c.market_spread.home_line!;
      expect(isQuarter(line)).toBe(true);
      expect(formatT4SpreadLine(line)).toMatch(/\.25$|\.75$/);
      expect(formatMarketSpreadWithConsensus(formatted)).toContain("consensus");
      const board = fairLinesToEdgeBoardRows([fairLineFromContract(c)]);
      const spread = board.find((r) => r.market === "Spread")!;
      expect(String(spread.best)).toMatch(/\.25|\.75/);
      expect(String(spread.best)).toContain("consensus");
      expect(spread.kei).toBe(formatted.fairSpread);
    }
  });

  it("T-10: home-team sign on card and Edge Board, including neutral sites", () => {
    for (const gid of Object.keys(contracts)) {
      const c = contracts[gid]!;
      const formatted = formatT4Display(c);
      expect(c.spread_sign_convention).toBe("home_team");
      const board = fairLinesToEdgeBoardRows([fairLineFromContract(c)]);
      const spread = board.find((r) => r.market === "Spread")!;
      expect(spread.kei).toBe(formatted.fairSpread);
      if (c.market_spread.home_line != null) {
        expect(spread.best).toBe(formatMarketSpreadWithConsensus(formatted));
      }
      if (NEUTRAL.includes(gid)) {
        expect(c.neutral_site).toBe(true);
        expect(c.venue_status).toBe("neutral");
        expect(renderT4CardHtml(c)).toContain('data-site="neutral"');
      } else {
        expect(c.neutral_site).toBe(false);
        expect(c.venue_status).toBe("home");
        expect(renderT4CardHtml(c)).toContain('data-site="home"');
      }
    }
  });

  it("T-11: Hamilton groups sum to 100.0% and are deterministic", () => {
    for (const c of Object.values(contracts)) {
      const ml = displayPctMoneyline(c.moneyline_probs);
      expect(Number((ml.home_win + ml.tie + ml.away_win).toFixed(10))).toBe(
        100,
      );
      const formatted = formatT4Display(c);
      const again = formatT4Display(c);
      expect(formatted.winTieAway).toBe(again.winTieAway);
    }
    const a = hamiltonRoundPct([1 / 3, 1 / 3, 1 / 3], ["a", "b", "c"]);
    const b = hamiltonRoundPct([1 / 3, 1 / 3, 1 / 3], ["a", "b", "c"]);
    expect(a).toEqual(b);
    expect(Number((a.a! + a.b! + a.c!).toFixed(10))).toBe(100);
  });

  it("T-13: card vs Edge Board formatted strings are identical on all 207", () => {
    for (const c of Object.values(contracts)) {
      const formatted = formatT4Display(c);
      const board = fairLinesToEdgeBoardRows([fairLineFromContract(c)]);
      const spread = board.find((r) => r.market === "Spread")!;
      const total = board.find((r) => r.market === "Total")!;
      expect(spread.kei).toBe(formatted.fairSpread);
      expect(total.kei).toBe(formatted.fairTotal);
      if (c.market_spread.home_line != null) {
        expect(spread.best).toBe(formatMarketSpreadWithConsensus(formatted));
      }
      if (c.market_total.line != null) {
        expect(total.best).toBe(formatMarketTotalWithConsensus(formatted));
      }
    }
  });

  it("T-15: Coming Soon stays ON; public NFL flags remain false", () => {
    expect(NFL_EDGE_BOARD_PUBLIC_ENABLED).toBe(false);
    expect(NFL_FAIR_LINES_PUBLIC_SPREAD_ENABLED).toBe(false);
    expect(NFL_FAIR_LINES_PUBLIC_ML_ENABLED).toBe(false);
    expect(NFL_FAIR_LINES_PUBLIC_TOTAL_ENABLED).toBe(false);
    expect(isNflFairLinesCustomerSurfaceClosed()).toBe(true);
    const api = readFileSync(
      path.join(__dirname, "../../app/api/nfl/fair-lines/route.ts"),
      "utf8",
    );
    const page = readFileSync(
      path.join(__dirname, "../../app/(pro)/pro/nfl/fair-lines/page.tsx"),
      "utf8",
    );
    expect(api).toContain("isNflFairLinesCustomerSurfaceClosed");
    expect(api).toContain("status: 503");
    expect(page).toContain("Coming soon");
    expect(page).toContain("FootballNumbersUnavailable");
  });

  it("formatters keep quarter-points and trim only unchanged trailing zeros", () => {
    expect(formatT4SpreadLine(-3.25)).toBe("-3.25");
    expect(formatT4SpreadLine(3.75)).toBe("+3.75");
    expect(formatT4SpreadLine(-3.5)).toBe("-3.5");
    expect(formatT4SpreadLine(0)).toBe("PK");
    expect(formatT4TotalLine(47.25)).toBe("47.25");
    expect(formatT4TotalLine(43.5)).toBe("43.5");
  });

  it("T-14: writes rendered card + Edge Board HTML for the required fixtures", () => {
    mkdirSync(renderedDir, { recursive: true });
    const ids = [
      ...FRESH_29,
      "2024_17_IND_NYG",
      "2024_19_LAC_HOU",
      "2024_18_CAR_ATL",
      "2024_18_JAX_IND",
      "2024_06_JAX_CHI",
      "2024_06_CIN_NYG",
      "2024_16_DEN_LAC",
    ];
    const unique = [...new Set(ids)];
    const index: string[] = [
      `<html><body><h1>Target #4 rendered evidence</h1><p>contract ${T4_CONTRACT_VERSION}</p>`,
    ];
    for (const gid of unique) {
      const row = allRows.find((r) => r.game_id === gid);
      if (!row) continue;
      const c = contractFromFixture(row);
      const formatted = formatT4Display(c);
      const card = renderT4CardHtml(c, formatted);
      const board = renderT4EdgeBoardHtml(c, formatted);
      writeFileSync(path.join(renderedDir, `${gid}_card.html`), card);
      writeFileSync(path.join(renderedDir, `${gid}_board.html`), board);
      index.push(`<h2>${gid}</h2>${card}${board}`);
    }
    index.push("</body></html>");
    writeFileSync(path.join(renderedDir, "index.html"), index.join("\n"));
    expect(FRESH_29).toHaveLength(29);
    const parsed = parseT4DisplayContract(contracts["2024_17_IND_NYG"]);
    expect(parsed?.fair_moneyline.home).toBe(102);
  });

  it("D1: single-book lines identify DraftKings; multi-book keep consensus", () => {
    const single = ["2024_06_CIN_NYG", "2024_17_IND_NYG"];
    const multi = ["2024_18_BUF_NE", "2024_06_JAX_CHI", "2024_18_CAR_ATL"];
    for (const gid of single) {
      const c = contracts[gid]!;
      expect(c.market_spread.source).toBe("book");
      expect(c.market_spread.is_consensus).toBe(false);
      expect(c.market_spread.book).toBe("draftkings");
      expect(c.market_spread.book_display).toBe("DraftKings");
      const formatted = formatT4Display(c);
      const spread = formatMarketSpreadWithConsensus(formatted);
      const total = formatMarketTotalWithConsensus(formatted);
      expect(spread).toContain("DraftKings");
      expect(spread).not.toContain("consensus");
      if (c.market_total.line != null && !c.market_total.is_consensus) {
        expect(total).toContain("DraftKings");
        expect(total).not.toContain("consensus");
      }
      const card = renderT4CardHtml(c, formatted);
      expect(card).toContain("DraftKings");
      expect(card).not.toContain("consensus");
    }
    for (const gid of multi) {
      const c = contracts[gid]!;
      expect(c.market_spread.source).toBe("market_consensus");
      expect(c.market_spread.is_consensus).toBe(true);
      expect(c.market_spread.book).toBeNull();
      const formatted = formatT4Display(c);
      expect(formatMarketSpreadWithConsensus(formatted)).toContain("consensus");
      expect(formatMarketSpreadWithConsensus(formatted)).not.toContain(
        "DraftKings",
      );
    }
  });

  it("D2: venue states are neutral, home, and unknown (no data-site when unknown)", () => {
    const jax = contracts["2024_06_JAX_CHI"]!;
    expect(jax.venue_status).toBe("neutral");
    expect(jax.neutral_site).toBe(true);
    expect(renderT4CardHtml(jax)).toContain('data-site="neutral"');

    const buf = contracts["2024_18_BUF_NE"]!;
    expect(buf.venue_status).toBe("home");
    expect(buf.neutral_site).toBe(false);
    expect(renderT4CardHtml(buf)).toContain('data-site="home"');

    const unknown: T4DisplayContract = {
      ...buf,
      game_id: "synthetic_unknown_venue",
      neutral_site: null,
      venue_status: "unknown",
    };
    expect(t4VenueStatus(unknown)).toBe("unknown");
    const html = renderT4CardHtml(unknown);
    expect(html).not.toContain("data-site=");
    expect(html).not.toContain('data-site="home"');
    const parsed = parseT4DisplayContract({
      ...unknown,
      venue_status: "unknown",
      neutral_site: null,
    });
    expect(parsed?.venue_status).toBe("unknown");
    expect(parsed?.neutral_site).toBeNull();
  });
});
