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
import { bookmakerHold } from "@/lib/line-curve/american";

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

export function parseAmericanOddsInput(raw: string): ParsedAmericanOdds {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: "Enter American odds." };
  }
  if (EVEN_TOKEN.test(trimmed)) {
    return { ok: true, price: 100 };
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
  return {
    sideA,
    sideB,
    impliedA,
    impliedB,
    noVigA,
    noVigB: 1 - noVigA,
    hold,
  };
}

/** Higher (more positive) American is the better price for the bettor. */
export function isBetterAmericanPrice(
  candidate: number,
  incumbent: number,
): boolean {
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
};

export type TwoBookCompareResult = {
  market: CalculatorMarket;
  bookA: TwoWayMarketResult;
  bookB: TwoWayMarketResult;
  betterSideA: BetterSide;
  betterSideB: BetterSide;
  lowerHoldBook: { book: string; hold: number; tied: boolean };
};

function pickBetterSide(
  bookALabel: string,
  priceA: number,
  bookBLabel: string,
  priceB: number,
): BetterSide {
  if (priceA === priceB) {
    return { book: bookALabel, price: priceA, tied: true };
  }
  if (isBetterAmericanPrice(priceA, priceB)) {
    return { book: bookALabel, price: priceA, tied: false };
  }
  return { book: bookBLabel, price: priceB, tied: false };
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
