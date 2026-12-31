/**
 * Educational two-way American-odds calculator.
 *
 * Spread, total, and moneyline use the same two-way juice math.
 * Inputs are what the user typed — never live Kos Edge quotes.
 */

import {
  americanImpliedProb,
  isValidAmericanOdds,
  noVigHomeProb,
} from "@/lib/american-odds";
import { bookmakerHold, fairAmericanFromProb } from "@/lib/line-curve/american";

export const CALCULATOR_MARKETS = ["spread", "total", "moneyline"] as const;
export type CalculatorMarket = (typeof CALCULATOR_MARKETS)[number];

export const EDUCATIONAL_CALCULATOR_LABEL = "Educational";

export const EDUCATIONAL_CALCULATOR_DISCLAIMER =
  "Educational calculator. Prices are what you typed — not a live Kos Edge quote, not a pick, and not a profitability claim.";

export const MARKET_SIDE_LABELS: Record<
  CalculatorMarket,
  { sideA: string; sideB: string }
> = {
  spread: { sideA: "Away spread price", sideB: "Home spread price" },
  total: { sideA: "Over price", sideB: "Under price" },
  moneyline: { sideA: "Away moneyline", sideB: "Home moneyline" },
};

export type ParsedAmericanOdds =
  | { ok: true; price: number }
  | { ok: false; error: string };

const EVEN_TOKEN = /^(even|ev)$/i;
const WHOLE_AMERICAN = /^-?\d+$/;
const MIXED_SIGN = /(?:\+.*[-−]|[-−].*\+)/;

export const MIXED_SIGN_ODDS_ERROR = "American odds cannot mix + and − signs.";

export const FAIR_AMERICAN_UNAVAILABLE = "unavailable";

export const SAME_PRICE_COPY = "Same price";

export function parseAmericanOddsInput(raw: string): ParsedAmericanOdds {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: "Enter American odds." };
  }
  if (EVEN_TOKEN.test(trimmed)) {
    return { ok: true, price: 100 };
  }
  if (MIXED_SIGN.test(trimmed)) {
    return { ok: false, error: MIXED_SIGN_ODDS_ERROR };
  }
  const normalized = trimmed.replace(/^\+/, "");
  if (!WHOLE_AMERICAN.test(normalized)) {
    return { ok: false, error: "American odds must be a whole number." };
  }
  const price = Number(normalized);
  if (!isValidAmericanOdds(price)) {
    return {
      ok: false,
      error:
        "American odds must be +100 or steeper (or −100 or steeper). Mid-range values are invalid.",
    };
  }
  return { ok: true, price };
}

export type TwoWayMarketResult = {
  sideA: number;
  sideB: number;
  impliedA: number;
  impliedB: number;
  noVigA: number;
  noVigB: number;
  hold: number;
  fairAmericanA: number | null;
  fairAmericanB: number | null;
};

export function twoWayMarket(
  sideA: number,
  sideB: number,
): TwoWayMarketResult | null {
  if (!isValidAmericanOdds(sideA) || !isValidAmericanOdds(sideB)) {
    return null;
  }
  const impliedA = americanImpliedProb(sideA);
  const impliedB = americanImpliedProb(sideB);
  const noVigA = noVigHomeProb(sideA, sideB);
  const hold = bookmakerHold(sideA, sideB);
  if (
    impliedA == null ||
    impliedB == null ||
    noVigA == null ||
    hold == null ||
    !Number.isFinite(noVigA)
  ) {
    return null;
  }
  const noVigB = 1 - noVigA;
  return {
    sideA,
    sideB,
    impliedA,
    impliedB,
    noVigA,
    noVigB,
    hold,
    fairAmericanA: fairAmericanFromProb(noVigA),
    fairAmericanB: fairAmericanFromProb(noVigB),
  };
}

/** +100 and −100 (and any other pair with identical implied) are the same price. */
export function americanPricesAreEquivalent(a: number, b: number): boolean {
  if (a === b) return true;
  const impliedA = americanImpliedProb(a);
  const impliedB = americanImpliedProb(b);
  return impliedA != null && impliedB != null && impliedA === impliedB;
}

/** Higher (more positive) American is better unless implied probability is equal. */
export function isBetterAmericanPrice(
  candidate: number,
  incumbent: number,
): boolean {
  if (americanPricesAreEquivalent(candidate, incumbent)) return false;
  return candidate > incumbent;
}

export type BookTwoWayInput = {
  label: string;
  sideA: number;
  sideB: number;
};

export type BetterSide = {
  book: string;
  price: number;
  tied: boolean;
  /** Better American minus the other book's American (0 if tied). */
  americanOddsDiff: number;
  /** Implied-prob gap in percentage points: worse − better (0 if tied). */
  impliedProbDiffPp: number;
};

export type TwoBookCompareResult = {
  market: CalculatorMarket;
  bookA: TwoWayMarketResult;
  bookB: TwoWayMarketResult;
  betterSideA: BetterSide;
  betterSideB: BetterSide;
  lowerHoldBook: { book: string; hold: number; tied: boolean };
};

function sideMargin(
  betterPrice: number,
  worsePrice: number,
): {
  americanOddsDiff: number;
  impliedProbDiffPp: number;
} {
  const impliedBetter = americanImpliedProb(betterPrice);
  const impliedWorse = americanImpliedProb(worsePrice);
  return {
    americanOddsDiff: betterPrice - worsePrice,
    impliedProbDiffPp:
      impliedBetter != null && impliedWorse != null
        ? (impliedWorse - impliedBetter) * 100
        : 0,
  };
}

function pickBetterSide(
  bookALabel: string,
  priceA: number,
  bookBLabel: string,
  priceB: number,
): BetterSide {
  if (americanPricesAreEquivalent(priceA, priceB)) {
    return {
      book: SAME_PRICE_COPY,
      price: priceA,
      tied: true,
      americanOddsDiff: 0,
      impliedProbDiffPp: 0,
    };
  }
  if (isBetterAmericanPrice(priceA, priceB)) {
    return {
      book: bookALabel,
      price: priceA,
      tied: false,
      ...sideMargin(priceA, priceB),
    };
  }
  return {
    book: bookBLabel,
    price: priceB,
    tied: false,
    ...sideMargin(priceB, priceA),
  };
}

export function compareTwoBooks(args: {
  market: CalculatorMarket;
  bookA: BookTwoWayInput;
  bookB: BookTwoWayInput;
}): TwoBookCompareResult | null {
  const bookA = twoWayMarket(args.bookA.sideA, args.bookA.sideB);
  const bookB = twoWayMarket(args.bookB.sideA, args.bookB.sideB);
  if (!bookA || !bookB) return null;

  const holdTied = bookA.hold === bookB.hold;
  const aHoldsLess = bookA.hold < bookB.hold;

  return {
    market: args.market,
    bookA,
    bookB,
    betterSideA: pickBetterSide(
      args.bookA.label,
      args.bookA.sideA,
      args.bookB.label,
      args.bookB.sideA,
    ),
    betterSideB: pickBetterSide(
      args.bookA.label,
      args.bookA.sideB,
      args.bookB.label,
      args.bookB.sideB,
    ),
    lowerHoldBook: {
      book: aHoldsLess ? args.bookA.label : args.bookB.label,
      hold: aHoldsLess ? bookA.hold : bookB.hold,
      tied: holdTied,
    },
  };
}

export function formatImpliedPct(prob: number): string {
  if (!Number.isFinite(prob)) return "—";
  return `${(prob * 100).toFixed(1)}%`;
}

export function formatHoldPct(hold: number): string {
  if (!Number.isFinite(hold)) return "—";
  return `${(hold * 100).toFixed(2)}%`;
}

export function formatSignedAmerican(price: number): string {
  if (!isValidAmericanOdds(price)) return "—";
  const n = Math.round(price);
  return n > 0 ? `+${n}` : String(n);
}

export function formatFairAmerican(price: number | null): string {
  if (price == null || !isValidAmericanOdds(price)) {
    return FAIR_AMERICAN_UNAVAILABLE;
  }
  return formatSignedAmerican(price);
}

/** Signed American-point gap (not itself a quote). */
export function formatAmericanOddsDiff(diff: number): string {
  if (!Number.isFinite(diff)) return FAIR_AMERICAN_UNAVAILABLE;
  const n = Math.round(diff);
  if (n === 0) return "0";
  return n > 0 ? `+${n}` : String(n);
}

export function formatImpliedProbDiffPp(pp: number): string {
  if (!Number.isFinite(pp)) return FAIR_AMERICAN_UNAVAILABLE;
  return `${pp.toFixed(1)} pp`;
}
