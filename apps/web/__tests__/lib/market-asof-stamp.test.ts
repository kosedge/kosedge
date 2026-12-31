import { describe, expect, it } from "vitest";

import {
  MARKET_ASOF_STALE_MS,
  boardAsOfFromUpdatedAts,
  formatMarketAsOfDisplay,
  marketAsOfHeaderSuffix,
  marketAsOfStamp,
  pickLatestIso,
  sanitizeMarketCaptureIso,
} from "@/lib/market-asof-stamp";

describe("market-asof-stamp", () => {
  it("does not fabricate a timestamp when source is blank", () => {
    for (const blank of [null, undefined, "", "   "]) {
      const stamp = marketAsOfStamp({ asOf: blank, kind: "odds" });
      expect(stamp.missing).toBe(true);
      expect(stamp.stale).toBe(false);
      expect(stamp.asOfIso).toBeNull();
      expect(stamp.text).toBe("Market as-of unavailable");
      expect(stamp.text).not.toMatch(/\d{4}/);
    }
  });

  it("stamps book + as-of when present (Compare Odds copy)", () => {
    const stamp = marketAsOfStamp({
      asOf: "2026-09-02T18:00:00.000Z",
      books: ["DraftKings", "FanDuel"],
      kind: "odds",
      nowMs: Date.parse("2026-09-02T19:00:00.000Z"),
    });
    expect(stamp.missing).toBe(false);
    expect(stamp.stale).toBe(false);
    expect(stamp.text).toContain("Odds as of");
    expect(stamp.text).toContain("DraftKings");
    expect(stamp.text).toContain("FanDuel");
    expect(stamp.text).not.toContain("unavailable");
  });

  it("marks stale when older than 6h and keeps source clock", () => {
    const asOf = "2026-09-01T12:00:00.000Z";
    const stamp = marketAsOfStamp({
      asOf,
      kind: "lines",
      nowMs: Date.parse("2026-09-02T00:00:00.000Z"),
      staleMs: MARKET_ASOF_STALE_MS,
    });
    expect(stamp.stale).toBe(true);
    expect(stamp.text).toContain("Lines as of");
    expect(stamp.text).toContain("stale");
    expect(stamp.asOfIso).toBe(asOf);
  });

  it("does not throw on NaN or non-string provenance (T6 fail-closed)", () => {
    expect(sanitizeMarketCaptureIso(Number.NaN)).toBeNull();
    expect(sanitizeMarketCaptureIso({ when: "yesterday" })).toBeNull();
    expect(sanitizeMarketCaptureIso(true)).toBeNull();
    expect(sanitizeMarketCaptureIso(1_766_000_000_000)).toBeNull();
  });

  it("pickLatestIso ignores blank / invalid and never invents now", () => {
    expect(pickLatestIso(null, undefined, "", "not-a-date")).toBeNull();
    expect(
      pickLatestIso(
        "2026-08-21T13:42:55+00:00",
        "2026-09-02T15:00:00.000Z",
        null,
      ),
    ).toBe("2026-09-02T15:00:00.000Z");
  });

  it("boardAsOfFromUpdatedAts refuses editorial fallback when blank", () => {
    expect(boardAsOfFromUpdatedAts([null, undefined, ""])).toBeNull();
    expect(
      boardAsOfFromUpdatedAts([
        null,
        "2026-09-02T10:00:00.000Z",
        "2026-09-01T10:00:00.000Z",
      ]),
    ).toBe("2026-09-02T10:00:00.000Z");
  });

  it("formatMarketAsOfDisplay is stable ET label", () => {
    const label = formatMarketAsOfDisplay("2026-09-02T18:00:00.000Z");
    expect(label).toMatch(/Sep/);
    expect(label).toMatch(/2026/);
  });

  it("header suffix replaces orphan ET — never invents a clock", () => {
    expect(marketAsOfHeaderSuffix({ asOf: null })).toBe("as-of unavailable");
    expect(marketAsOfHeaderSuffix({ asOf: "" })).toBe("as-of unavailable");
    expect(
      marketAsOfHeaderSuffix({
        asOf: "2026-09-02T18:00:00.000Z",
        nowMs: Date.parse("2026-09-02T19:00:00.000Z"),
      }),
    ).toMatch(/^as of /);
    expect(
      marketAsOfHeaderSuffix({
        asOf: "2026-09-01T12:00:00.000Z",
        nowMs: Date.parse("2026-09-02T00:00:00.000Z"),
      }),
    ).toContain("stale");
  });

  it("rejects near-now microsecond invent clocks", () => {
    const invent = "2026-09-03T01:36:14.123456+00:00";
    expect(
      sanitizeMarketCaptureIso(invent, Date.parse("2026-09-03T01:36:20.000Z")),
    ).toBeNull();
    expect(
      marketAsOfStamp({
        asOf: invent,
        kind: "lines",
        nowMs: Date.parse("2026-09-03T01:36:20.000Z"),
      }).text,
    ).toBe("Market as-of unavailable");
    // Second-resolution stored capture (Aug 21) still stamps.
    expect(
      sanitizeMarketCaptureIso(
        "2026-08-21T13:42:55+00:00",
        Date.parse("2026-09-03T01:36:20.000Z"),
      ),
    ).toBe("2026-08-21T13:42:55+00:00");
  });
});
