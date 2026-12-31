/**
 * Public methodology / limitations copy for pre-pay transparency.
 *
 * Every factual sentence is a TransparencyClaim with a repo citation.
 * Riley Nash fact-gates this list — do not add unsourced sentences to pages.
 * Confidence copy is mechanism only (never accuracy / hit rate).
 * Performance figures belong only in VerifiedPerformanceRecords.
 */

export const LIMITATIONS_HREF = "/limitations";
export const METHODOLOGY_HREF = "/methodology";

export type TransparencyPageId = "methodology" | "limitations" | "hub";

export type TransparencyClaim = {
  id: string;
  section: string;
  text: string;
  cite: string;
  pages: readonly TransparencyPageId[];
};

export const TRANSPARENCY_CLAIMS: readonly TransparencyClaim[] = [
  {
    id: "C-STATUS-1",
    section: "status",
    text: "NFL public number boards remain NO-GO, and Coming Soon stays on, while NFL_EDGE_BOARD_PUBLIC_ENABLED is false.",
    cite: "apps/web/lib/cfb-edge-board-public.ts; docs/ops/FOOTBALL_NUMBERS_REOPENING_TRACKER.md; docs/security/CONTROLLED_RESTORATION_CHECKLIST.md",
    pages: ["methodology", "limitations", "hub"],
  },
  {
    id: "C-STATUS-2",
    section: "status",
    text: "CFB public number boards stay dark independently while CFB_EDGE_BOARD_PUBLIC_ENABLED is false.",
    cite: "apps/web/lib/cfb-edge-board-public.ts; docs/ops/FOOTBALL_NUMBERS_REOPENING_TRACKER.md",
    pages: ["methodology", "limitations"],
  },
  {
    id: "C-STATUS-3",
    section: "status",
    text: "The NFL Fair Lines certified production slot is unbound (CERT=0): no certified run_id and sha256 is bound, and no result is independently certified.",
    cite: "apps/web/lib/cfb-edge-board-public.ts; docs/ops/NFL_FAIR_LINES_PRODUCTION_CERT_PRODUCT_2026-09-17.md; docs/security/CONTROLLED_RESTORATION_CHECKLIST.md",
    pages: ["methodology", "limitations", "hub"],
  },
  {
    id: "C-PERF-1",
    section: "performance",
    text: "Performance reporting is pending independent validation.",
    cite: "apps/web/lib/verified-performance-records.json; docs/ops/NFL_FAIR_LINES_PRODUCTION_CERT_PRODUCT_2026-09-17.md",
    pages: ["methodology", "limitations", "hub"],
  },
  {
    id: "C-PERF-2",
    section: "performance",
    text: "These pages do not publish a historical record, win rate, ROI, CLV figure, or backtest number until a row is approved in the verified-performance config with an independent validation id.",
    cite: "apps/web/lib/verified-performance-records.ts; apps/web/components/VerifiedPerformanceRecords.tsx",
    pages: ["methodology", "limitations", "hub"],
  },
  {
    id: "C-KEI-1",
    section: "kei",
    text: "KEI is the Kos Edge Index: the published handicap after Model plus late information.",
    cite: "apps/web/lib/kei-brand.ts; apps/web/lib/model-transparency-hub.ts; apps/web/lib/nfl-decision-engine.ts",
    pages: ["methodology"],
  },
  {
    id: "C-KEI-2",
    section: "kei",
    text: "Model is the research fair — a simulation / strength snapshot. It does not drive PLAY or LEAN on its own.",
    cite: "apps/web/lib/nfl-decision-engine.ts; services/model-service/src/services/nfl_model_handicap.py",
    pages: ["methodology"],
  },
  {
    id: "C-KEI-3",
    section: "kei",
    text: "Edge and tags compare KEI to the best available market price — never Model versus market for PLAY or LEAN.",
    cite: "apps/web/lib/nfl-decision-engine.ts; apps/web/lib/nfl-tag-policy.ts",
    pages: ["methodology", "limitations"],
  },
  {
    id: "C-KEI-4",
    section: "kei",
    text: "On NFL fair-line rows, spreadHome and totalMean are aliases of the KEI handicap.",
    cite: "apps/web/lib/nfl-fair-lines.ts",
    pages: ["methodology"],
  },
  {
    id: "C-KEI-5",
    section: "kei",
    text: "The Model column can differ from KEI when a pre-blend snapshot or a handicap-role reprice exists; otherwise Model equals KEI (identity). Cosmetic deltas are not invented.",
    cite: "services/model-service/src/services/nfl_model_handicap.py",
    pages: ["methodology", "limitations"],
  },
  {
    id: "C-KEI-6",
    section: "kei",
    text: "The intended KEI reprice folds in injury / QB confirmation, rest, travel, and weather while leaving Model research fair frozen.",
    cite: "services/model-service/src/services/nfl_kei_week1_reprice.py; services/model-service/src/services/nfl_injury_kei_cadence.py; docs/runbooks/nfl-kickoff-injury-kei.md",
    pages: ["methodology"],
  },
  {
    id: "C-KEI-7",
    section: "kei",
    text: "Week 1 published fair and edge currently use a fail-closed identity binder, so Week 1 KEI cannot write handicap columns that drive published fair or edge.",
    cite: "services/model-service/src/services/nfl_kei_week1_reprice.py",
    pages: ["methodology", "limitations"],
  },
  {
    id: "C-KEI-8",
    section: "kei",
    text: "The injury-report cadence reprice path is library-only and is not wired into published fair lines.",
    cite: "services/model-service/src/services/nfl_model_handicap.py",
    pages: ["methodology", "limitations"],
  },
  {
    id: "C-KEI-9",
    section: "kei",
    text: "Estimates on this platform are research estimates, not instructions to bet and not a profitability promise.",
    cite: "apps/web/lib/model-transparency-hub.ts",
    pages: ["methodology", "limitations"],
  },
  {
    id: "C-CONF-1",
    section: "confidence",
    text: "Confidence is a process score used as a gate alongside edge magnitude. Edge size and confidence stay separate — they are not one blended accuracy score.",
    cite: "apps/web/lib/nfl-tag-policy.ts; apps/web/lib/nfl-decision-engine.ts",
    pages: ["methodology", "limitations"],
  },
  {
    id: "C-CONF-2",
    section: "confidence",
    text: "Unless a different base is supplied, the score starts at a tier base of 0.72.",
    cite: "apps/web/lib/nfl-tag-policy.ts (CONFIDENCE_TIER_BASE); apps/web/lib/nfl-decision-engine.ts (assessConfidence)",
    pages: ["methodology"],
  },
  {
    id: "C-CONF-3",
    section: "confidence",
    text: "Unresolved injury, unstable scheme, unresolved weather, unresolved QB, conflicting inputs, and thin liquidity each reduce the score. A missing injury wire fails closed as not clear.",
    cite: "apps/web/lib/nfl-decision-engine.ts (assessConfidence, resolveInjuryClear)",
    pages: ["methodology", "limitations"],
  },
  {
    id: "C-CONF-4",
    section: "confidence",
    text: "Scores map to LOW below 0.55, MEDIUM from 0.55 up to but not including 0.75, and HIGH at 0.75 and above. Those bands are process labels. They are not hit rates and not a claim that a number is accurate.",
    cite: "apps/web/lib/nfl-decision-engine.ts (confidenceBand)",
    pages: ["methodology", "limitations"],
  },
  {
    id: "C-CONF-5",
    section: "confidence",
    text: "On the Edge Board, confidence is shown as Conf {BAND}. A percent is shown only when the score is not a tier-constant landing; tier-constant 0.72 / MEDIUM landings are labeled as a band, not a calibrated percent.",
    cite: "apps/web/components/EdgeBoard.tsx (formatConfidenceLabel)",
    pages: ["methodology"],
  },
  {
    id: "C-CONF-6",
    section: "confidence",
    text: "HIGH confidence chrome is not currently reachable because the tier base 0.72 is below the HIGH cut 0.75.",
    cite: "apps/web/lib/nfl-dead-tiers.ts (HIGH_CONFIDENCE_BAND_REACHABLE)",
    pages: ["methodology", "limitations"],
  },
  {
    id: "C-CONF-7",
    section: "confidence",
    text: "PLAY tags also require the confidence score to clear 0.55 (CONFIDENCE_PLAY_MIN).",
    cite: "apps/web/lib/nfl-tag-policy.ts; apps/web/lib/nfl-decision-engine.ts (confidenceOkForPlay)",
    pages: ["methodology"],
  },
  {
    id: "C-DATA-1",
    section: "sources",
    text: "Market prices are pulled from The Odds API (the-odds-api.com).",
    cite: "apps/web/lib/odds-api.ts",
    pages: ["methodology", "limitations"],
  },
  {
    id: "C-DATA-2",
    section: "sources",
    text: "Play-by-play, roster, and depth packaging use nflverse identities.",
    cite: "apps/web/lib/nfl-canonical-teams.ts; apps/web/lib/nfl-edge-board-week.ts",
    pages: ["methodology"],
  },
  {
    id: "C-DATA-3",
    section: "sources",
    text: "Weather for KEI uses Open-Meteo or National Weather Service forecasts when available. Indoor / dome roofs skip weather. Missing weather does not invent climatology and does not move KEI.",
    cite: "services/model-service/src/services/nfl_rest_weather_feed.py; services/model-service/src/services/nfl_kei_week1_reprice.py; services/model-service/src/services/nfl_rest_weather_game_card.py",
    pages: ["methodology", "limitations"],
  },
  {
    id: "C-DATA-4",
    section: "sources",
    text: "NFL news and camp notes may include ESPN and other named wires, including RotoWire RSS. Those feeds are not a pricing engine.",
    cite: "apps/web/lib/nfl-espn-news.ts; apps/web/lib/nfl-camp-desk.ts; apps/web/lib/model-transparency-hub.ts",
    pages: ["methodology"],
  },
  {
    id: "C-DATA-5",
    section: "sources",
    text: "Fantasy ADP, when shown, is FantasyPros consensus ADP.",
    cite: "apps/web/lib/fantasy/adp-fantasypros.ts",
    pages: ["methodology"],
  },
  {
    id: "C-DATA-6",
    section: "sources",
    text: "Depth charts on product boards are a packaged model depth chart, not a live Club Desk injury feed.",
    cite: "apps/web/lib/nfl-surface-honesty.ts",
    pages: ["methodology", "limitations"],
  },
  {
    id: "C-DATA-7",
    section: "sources",
    text: "Compare Odds designated books are DraftKings, FanDuel, BetMGM, BetRivers, Hard Rock Bet, Fanatics, Bovada, Caesars (williamhill_us), BetOnline, Bet365, Circa, and Betr. Bet365, Circa, and Betr are not carried for NFL on The Odds API in us/us2.",
    cite: "apps/web/lib/odds-api.ts (ALLOWED_BOOKS, NFL_ODDS_API_NOT_CARRIED_BOOKS)",
    pages: ["methodology", "limitations"],
  },
  {
    id: "C-CAD-1",
    section: "cadence",
    text: "Injury → KEI windows (America/New_York): midweek Thursday 16:00 ET (affected games), Friday final 16:00 ET (full slate), gameday inactives about 90 minutes before kickoff, and post-game with no KEI change (Tuesday power-rating update only).",
    cite: "services/model-service/src/services/nfl_injury_kei_cadence.py (DEFAULT_WINDOWS); docs/runbooks/nfl-kickoff-injury-kei.md",
    pages: ["methodology"],
  },
  {
    id: "C-CAD-2",
    section: "cadence",
    text: "Those windows are designed to update source-of-truth depth, Active power ratings, KEI handicap, and Edge tags versus the current market. They do not overwrite Model research fair midweek.",
    cite: "services/model-service/src/services/nfl_injury_kei_cadence.py; docs/runbooks/nfl-kickoff-injury-kei.md",
    pages: ["methodology", "limitations"],
  },
  {
    id: "C-LIM-1",
    section: "limitations",
    text: "Spread PLAY may fire only when absolute spread edge is at least 2.5 points and below 7.0 points (policy spread_play_v2_cap7).",
    cite: "NFL_SPREAD_PLAY_LOCKED.md; apps/web/lib/nfl-spread-play-lock.ts",
    pages: ["methodology", "limitations"],
  },
  {
    id: "C-LIM-2",
    section: "limitations",
    text: "Totals PLAY is sat. Totals may be LEAN or PASS, never PLAY, until a separate authorization after a green unused holdout.",
    cite: "NFL_SPREAD_PLAY_LOCKED.md; apps/web/lib/nfl-spread-play-lock.ts (TOTAL_PLAY_ENABLED)",
    pages: ["methodology", "limitations"],
  },
  {
    id: "C-LIM-3",
    section: "limitations",
    text: "Prop PLAY stake tags stay off (NFL_PROPS_PLAY_STAKE_ELIGIBLE is false).",
    cite: "apps/web/lib/nfl-dead-tiers.ts; NFL_SPREAD_PLAY_LOCKED.md",
    pages: ["methodology", "limitations"],
  },
  {
    id: "C-LIM-4",
    section: "limitations",
    text: "Independent Fair Lines market gates for spread, moneyline, and total default to false. PLAY and Kelly chrome stay suppressed.",
    cite: "apps/web/lib/cfb-edge-board-public.ts; docs/ops/NFL_FAIR_LINES_PRODUCTION_CERT_PRODUCT_2026-09-17.md",
    pages: ["limitations"],
  },
  {
    id: "C-LIM-5",
    section: "limitations",
    text: "Honest empty, preseason, markets-only, and engine-warming states are shown instead of inventing board rows.",
    cite: "apps/web/lib/model-transparency-hub.ts (MODEL_TRANSPARENCY_SHOW)",
    pages: ["methodology", "limitations"],
  },
  {
    id: "C-LIM-6",
    section: "limitations",
    text: "KosEdge does not invent KEI, copy books into KEI cells, or imply CLV from a short live sample.",
    cite: "apps/web/lib/model-transparency-hub.ts (MODEL_TRANSPARENCY_DONT)",
    pages: ["methodology", "limitations"],
  },
  {
    id: "C-LIM-7",
    section: "limitations",
    text: "Sealed-season results are not published on these pages.",
    cite: "docs/security/CONTROLLED_RESTORATION_CHECKLIST.md",
    pages: ["methodology", "limitations", "hub"],
  },
  {
    id: "C-LIM-8",
    section: "limitations",
    text: "Fantasy Model rank is projection order, not recommended pick order.",
    cite: "apps/web/lib/model-transparency-hub.ts (MODEL_TRANSPARENCY_SHOW)",
    pages: ["methodology"],
  },
  {
    id: "C-LIM-9",
    section: "limitations",
    text: "Open QB competition widens uncertainty and lowers confidence rather than locking a fake spread.",
    cite: "services/model-service/src/services/nfl_kei_week1_reprice.py",
    pages: ["limitations"],
  },
  {
    id: "C-LIM-10",
    section: "limitations",
    text: "KosEdge does not sell locks, pick-service instructions, or a sure thing.",
    cite: "apps/web/lib/model-transparency-hub.ts (MODEL_TRANSPARENCY_DONT)",
    pages: ["methodology", "limitations"],
  },
] as const;

const CLAIM_BY_ID = new Map(
  TRANSPARENCY_CLAIMS.map((claim) => [claim.id, claim]),
);

export function getTransparencyClaim(id: string): TransparencyClaim {
  const claim = CLAIM_BY_ID.get(id);
  if (!claim) {
    throw new Error(`Unknown transparency claim id: ${id}`);
  }
  return claim;
}

export function claimsFor(
  page: TransparencyPageId,
  section?: string,
): TransparencyClaim[] {
  return TRANSPARENCY_CLAIMS.filter((claim) => {
    if (!claim.pages.includes(page)) return false;
    if (section && claim.section !== section) return false;
    return true;
  });
}

export const PERFORMANCE_PENDING_HEADING = "Historical performance";

export const FORBIDDEN_PUBLIC_PERFORMANCE_PATTERNS = [
  /guaranteed edge/i,
  /lock of the (day|week)/i,
  /must bet/i,
  /can't lose/i,
  /held-out 2025/i,
  /13-season/i,
  /beats the market by/i,
  /win rate of/i,
  /ROI of/i,
  /CLV of/i,
] as const;

export function publicTransparencyCopyBlob(page?: TransparencyPageId): string {
  const rows = page
    ? TRANSPARENCY_CLAIMS.filter((c) => c.pages.includes(page))
    : TRANSPARENCY_CLAIMS;
  return rows.map((c) => c.text).join("\n");
}

export function assertPublicTransparencyCopySafe(
  copy = publicTransparencyCopyBlob(),
): void {
  for (const pattern of FORBIDDEN_PUBLIC_PERFORMANCE_PATTERNS) {
    if (pattern.test(copy)) {
      throw new Error(
        `Public transparency copy contains forbidden performance phrase: ${pattern}`,
      );
    }
  }
}
