import { describe, expect, it } from "vitest";
import {
  CALCULATOR_MARKETS,
  MARKET_SIDE_LABELS,
  compareTwoBooks,
  formatSignedAmerican,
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
    }
  });

  it("treats more positive American as the better price", () => {
    expect(isBetterAmericanPrice(150, -110)).toBe(true);
    expect(isBetterAmericanPrice(-105, -110)).toBe(true);
    expect(isBetterAmericanPrice(-110, -105)).toBe(false);
    expect(formatSignedAmerican(150)).toBe("+150");
    expect(formatSignedAmerican(-110)).toBe("-110");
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
