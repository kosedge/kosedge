import { describe, expect, it } from "vitest";
import { fairAmericanFromProb } from "@/lib/line-curve/american";
import {
  CALCULATOR_MARKETS,
  FAIR_AMERICAN_UNAVAILABLE,
  MARKET_SIDE_LABELS,
  MIXED_SIGN_ODDS_ERROR,
  compareTwoBooks,
  formatFairAmerican,
  formatSignedAmerican,
  SAME_PRICE_COPY,
  americanPricesAreEquivalent,
  isBetterAmericanPrice,
  parseAmericanOddsInput,
  twoWayMarket,
} from "@/lib/market-calculator";

describe("educational market calculator math", () => {
  it("covers spread, total, and moneyline with equal two-way labels", () => {
    expect([...CALCULATOR_MARKETS]).toEqual(["spread", "total", "moneyline"]);
    expect(MARKET_SIDE_LABELS.spread.sideA).toMatch(/spread/i);
    expect(MARKET_SIDE_LABELS.total.sideA).toMatch(/over/i);
    expect(MARKET_SIDE_LABELS.moneyline.sideA).toMatch(/moneyline/i);
  });

  it("parses positive, negative, and even American odds", () => {
    expect(parseAmericanOddsInput("+150")).toEqual({ ok: true, price: 150 });
    expect(parseAmericanOddsInput("-110")).toEqual({ ok: true, price: -110 });
    expect(parseAmericanOddsInput("even")).toEqual({ ok: true, price: 100 });
    expect(parseAmericanOddsInput("EV")).toEqual({ ok: true, price: 100 });
    expect(parseAmericanOddsInput("100")).toEqual({ ok: true, price: 100 });
  });

  it("rejects invalid inputs instead of inventing prices", () => {
    expect(parseAmericanOddsInput("").ok).toBe(false);
    expect(parseAmericanOddsInput("abc").ok).toBe(false);
    expect(parseAmericanOddsInput("0").ok).toBe(false);
    expect(parseAmericanOddsInput("+0").ok).toBe(false);
    expect(parseAmericanOddsInput("50").ok).toBe(false);
    expect(parseAmericanOddsInput("-66").ok).toBe(false);
    expect(parseAmericanOddsInput("110.5").ok).toBe(false);
    expect(parseAmericanOddsInput("+-110")).toEqual({
      ok: false,
      error: MIXED_SIGN_ODDS_ERROR,
    });
    expect(parseAmericanOddsInput("-+110").ok).toBe(false);
    expect(parseAmericanOddsInput("+−110").ok).toBe(false);
  });

  it("converts even markets and -110 juice", () => {
    const even = twoWayMarket(100, 100);
    expect(even).not.toBeNull();
    expect(even!.impliedA).toBeCloseTo(0.5, 6);
    expect(even!.impliedB).toBeCloseTo(0.5, 6);
    expect(even!.noVigA).toBeCloseTo(0.5, 6);
    expect(even!.hold).toBeCloseTo(0, 6);

    const juice = twoWayMarket(-110, -110);
    expect(juice).not.toBeNull();
    expect(juice!.impliedA).toBeCloseTo(110 / 210, 6);
    expect(juice!.noVigA).toBeCloseTo(0.5, 6);
    expect(juice!.hold).toBeCloseTo(220 / 210 - 1, 6);
    expect(juice!.fairAmericanA).toBe(100);
    expect(juice!.fairAmericanB).toBe(100);
  });

  it("maps no-vig probability to fair American odds per side", () => {
    const juice = twoWayMarket(-110, -110);
    expect(juice?.fairAmericanA).toBe(100);
    expect(juice?.fairAmericanB).toBe(100);
    expect(formatFairAmerican(juice!.fairAmericanA)).toBe("+100");

    const even = twoWayMarket(100, 100);
    expect(even?.fairAmericanA).toBe(100);
    expect(even?.fairAmericanB).toBe(100);

    const plusMinus = twoWayMarket(-150, 130);
    expect(plusMinus).not.toBeNull();
    expect(plusMinus!.fairAmericanA).toBe(-138);
    expect(plusMinus!.fairAmericanB).toBe(138);

    const skewed = twoWayMarket(-300, 200);
    expect(skewed).not.toBeNull();
    expect(skewed!.fairAmericanA).toBe(-225);
    expect(skewed!.fairAmericanB).toBe(225);
  });

  it("rejects invalid probabilities instead of returning ±10000", () => {
    expect(fairAmericanFromProb(0)).toBeNull();
    expect(fairAmericanFromProb(-0.1)).toBeNull();
    expect(fairAmericanFromProb(1)).toBeNull();
    expect(fairAmericanFromProb(1.2)).toBeNull();
    expect(fairAmericanFromProb(Number.NaN)).toBeNull();
    expect(formatFairAmerican(null)).toBe(FAIR_AMERICAN_UNAVAILABLE);
  });

  it("removes vig on plus/minus two-way markets for every market type", () => {
    for (const market of CALCULATOR_MARKETS) {
      const result = compareTwoBooks({
        market,
        bookA: { label: "Book A", sideA: -110, sideB: -110 },
        bookB: { label: "Book B", sideA: 100, sideB: -120 },
      });
      expect(result, market).not.toBeNull();
      expect(result!.bookA.noVigA + result!.bookA.noVigB).toBeCloseTo(1, 6);
      expect(result!.bookB.noVigA + result!.bookB.noVigB).toBeCloseTo(1, 6);
      expect(result!.betterSideA.book).toBe("Book B");
      expect(result!.betterSideA.price).toBe(100);
      expect(result!.betterSideB.book).toBe("Book A");
      expect(result!.betterSideB.price).toBe(-110);
      expect(result!.lowerHoldBook.hold).toBeCloseTo(
        Math.min(result!.bookA.hold, result!.bookB.hold),
        6,
      );
      expect(result!.betterSideA.tied).toBe(false);
      expect(result!.betterSideA.americanOddsDiff).toBe(210);
      expect(result!.betterSideA.impliedProbDiffPp).toBeCloseTo(
        (110 / 210 - 0.5) * 100,
        6,
      );
      expect(result!.betterSideB.americanOddsDiff).toBe(10);
      expect(result!.betterSideB.impliedProbDiffPp).toBeCloseTo(
        (120 / 220 - 110 / 210) * 100,
        6,
      );
    }
  });

  it("shows American odds and implied-probability margin for the better book", () => {
    const result = compareTwoBooks({
      market: "total",
      bookA: { label: "Book A", sideA: -110, sideB: -110 },
      bookB: { label: "Book B", sideA: 105, sideB: -125 },
    });
    expect(result).not.toBeNull();
    expect(result!.betterSideA.book).toBe("Book B");
    expect(result!.betterSideA.americanOddsDiff).toBe(215);
    expect(result!.betterSideA.impliedProbDiffPp).toBeCloseTo(
      (110 / 210 - 100 / 205) * 100,
      6,
    );
    expect(result!.betterSideB.book).toBe("Book A");
    expect(result!.betterSideB.americanOddsDiff).toBe(15);
    expect(result!.betterSideB.impliedProbDiffPp).toBeCloseTo(
      (125 / 225 - 110 / 210) * 100,
      6,
    );
  });

  it("reports zero margin when two books post the same prices", () => {
    const tied = compareTwoBooks({
      market: "moneyline",
      bookA: { label: "Book A", sideA: -110, sideB: -110 },
      bookB: { label: "Book B", sideA: -110, sideB: -110 },
    });
    expect(tied).not.toBeNull();
    expect(tied!.betterSideA.tied).toBe(true);
    expect(tied!.betterSideA.americanOddsDiff).toBe(0);
    expect(tied!.betterSideA.impliedProbDiffPp).toBe(0);
    expect(tied!.betterSideB.tied).toBe(true);
    expect(tied!.betterSideB.americanOddsDiff).toBe(0);
  });

  it("treats more positive American as the better price", () => {
    expect(isBetterAmericanPrice(150, -110)).toBe(true);
    expect(isBetterAmericanPrice(-105, -110)).toBe(true);
    expect(isBetterAmericanPrice(-110, -105)).toBe(false);
    expect(formatSignedAmerican(150)).toBe("+150");
    expect(formatSignedAmerican(-110)).toBe("-110");
  });

  it("formats very long American odds as plain integers, never scientific notation", () => {
    expect(formatSignedAmerican(1_000_000_000_000)).toBe("+1000000000000");
    expect(formatSignedAmerican(-1_000_000_000_000)).toBe("-1000000000000");
    const huge = formatSignedAmerican(1e21);
    expect(huge).toMatch(/^\+\d+$/);
    expect(huge).not.toMatch(/e/i);
    expect(formatSignedAmerican(-1e21)).toMatch(/^-\d+$/);
    expect(formatSignedAmerican(-1e21)).not.toMatch(/e/i);
  });

  it("treats +100 and -100 as the same price, not a better book", () => {
    expect(americanPricesAreEquivalent(100, -100)).toBe(true);
    expect(isBetterAmericanPrice(100, -100)).toBe(false);
    expect(isBetterAmericanPrice(-100, 100)).toBe(false);
    const plusMinusEven = compareTwoBooks({
      market: "moneyline",
      bookA: { label: "Book A", sideA: 100, sideB: -110 },
      bookB: { label: "Book B", sideA: -100, sideB: -110 },
    });
    expect(plusMinusEven).not.toBeNull();
    expect(plusMinusEven!.betterSideA.tied).toBe(true);
    expect(plusMinusEven!.betterSideA.book).toBe(SAME_PRICE_COPY);
    expect(plusMinusEven!.betterSideA.americanOddsDiff).toBe(0);
    expect(plusMinusEven!.betterSideA.impliedProbDiffPp).toBe(0);
    expect(plusMinusEven!.betterSideB.tied).toBe(true);
  });

  it("treats other exact implied-probability ties as Same price", () => {
    expect(americanPricesAreEquivalent(-110, -110)).toBe(true);
    expect(americanPricesAreEquivalent(150, 150)).toBe(true);
    expect(americanPricesAreEquivalent(100, 100)).toBe(true);
    expect(isBetterAmericanPrice(-110, -110)).toBe(false);
    const evenVsEven = compareTwoBooks({
      market: "spread",
      bookA: { label: "Book A", sideA: 100, sideB: 100 },
      bookB: { label: "Book B", sideA: -100, sideB: -100 },
    });
    expect(evenVsEven).not.toBeNull();
    expect(evenVsEven!.betterSideA.tied).toBe(true);
    expect(evenVsEven!.betterSideB.tied).toBe(true);
    expect(evenVsEven!.betterSideA.book).toBe(SAME_PRICE_COPY);
    expect(evenVsEven!.betterSideB.book).toBe(SAME_PRICE_COPY);
  });

  it("returns null when a two-way pair is incomplete", () => {
    expect(twoWayMarket(-110, 50)).toBeNull();
    expect(
      compareTwoBooks({
        market: "spread",
        bookA: { label: "A", sideA: -110, sideB: -110 },
        bookB: { label: "B", sideA: 0, sideB: -110 },
      }),
    ).toBeNull();
  });
});
