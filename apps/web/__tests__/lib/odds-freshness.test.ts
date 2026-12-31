import { describe, expect, it } from "vitest";
import {
  classifyOddsCompareFreshness,
  isLiveOddsQuote,
  oddsQuoteStatusForPayload,
  payloadHasCarriedWithoutQuotes,
} from "@/lib/odds-freshness";

const carriedBooks = [
  { feedStatus: "carried" },
  { feedStatus: "carried" },
];

describe("odds compare freshness", () => {
  it("does not treat empty rows as live, even when books are carried", () => {
    const payload = {
      rows: [],
      asOf: null,
      books: carriedBooks,
      quoteStatus: "empty",
    };
    expect(oddsQuoteStatusForPayload(payload)).toBe("empty");
    expect(isLiveOddsQuote("empty")).toBe(false);
    expect(payloadHasCarriedWithoutQuotes(payload)).toBe(true);
  });

  it("does not treat asOf-null rows as live", () => {
    expect(
      classifyOddsCompareFreshness({
        loadStatus: "ready",
        payload: {
          rows: [{ id: "g1" }],
          asOf: null,
          books: carriedBooks,
        },
      }),
    ).toBe("empty");
  });

  it("labels a prior snapshot stale instead of live", () => {
    expect(
      classifyOddsCompareFreshness({
        loadStatus: "ready",
        payload: {
          rows: [{ id: "g1" }],
          asOf: "2026-12-30T00:00:00.000Z",
          stale: true,
        },
      }),
    ).toBe("stale");
    expect(isLiveOddsQuote("stale")).toBe(false);
  });

  it("marks fetch errors unavailable", () => {
    expect(
      classifyOddsCompareFreshness({
        loadStatus: "error",
        payload: null,
      }),
    ).toBe("unavailable");
    expect(isLiveOddsQuote("unavailable")).toBe(false);
  });

  it("is live only with rows and an as-of that is not stale", () => {
    expect(
      classifyOddsCompareFreshness({
        loadStatus: "ready",
        payload: {
          rows: [{ id: "g1" }],
          asOf: "2026-12-31T00:00:00.000Z",
          stale: false,
          books: carriedBooks,
        },
      }),
    ).toBe("live");
  });
});
