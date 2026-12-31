import { describe, expect, it } from "vitest";
import {
  isPlausibleNflCurrentDisplay,
  sanitizeNflMl,
  sanitizeNflSpread,
  sanitizeNflTotal,
  toFiniteNumber,
} from "@/lib/nfl-market-line-hygiene";

describe("nfl-market-line-hygiene", () => {
  it("keeps posted NFL book shapes including PK and unicode minus", () => {
    expect(sanitizeNflSpread(-3.5).value).toBe(-3.5);
    expect(sanitizeNflSpread(-3).value).toBe(-3);
    expect(sanitizeNflSpread(0).value).toBe(0);
    expect(sanitizeNflSpread(7).value).toBe(7);
    expect(toFiniteNumber("−3.5")).toBe(-3.5);
    expect(sanitizeNflSpread("−3.5").value).toBe(-3.5);
    expect(sanitizeNflTotal(44.5).value).toBe(44.5);
    expect(sanitizeNflMl(-150).value).toBe(-150);
  });

  it("rejects 3.8 / 2.4 / AVG tenths and does not round them", () => {
    expect(sanitizeNflSpread(-3.58)).toEqual({
      value: null,
      reason: "not_half_point",
    });
    expect(sanitizeNflSpread(3.8).value).toBeNull();
    expect(sanitizeNflSpread(2.4).value).toBeNull();
    expect(sanitizeNflSpread(0.17).value).toBeNull();
    expect(sanitizeNflTotal(44.42).value).toBeNull();
    expect(sanitizeNflTotal(2.4).value).toBeNull();
    expect(sanitizeNflSpread(-110).reason).toBe("out_of_range");
  });

  it("keeps quarter-point consensus lines (.25 / .75) without rounding them", () => {
    expect(sanitizeNflSpread(-4.25).value).toBe(-4.25);
    expect(sanitizeNflSpread(3.75).value).toBe(3.75);
    expect(sanitizeNflTotal(47.25).value).toBe(47.25);
    expect(sanitizeNflTotal(51.75).value).toBe(51.75);
    expect(isPlausibleNflCurrentDisplay("-4.25", "spread")).toBe(true);
    expect(isPlausibleNflCurrentDisplay("47.25", "total")).toBe(true);
  });

  it("does not reject Current because it equals Open", () => {
    expect(sanitizeNflSpread(-3.5).value).toBe(-3.5);
    expect(sanitizeNflTotal(44.5).value).toBe(44.5);
  });

  it("accepts away-spread display labels only when book-shaped", () => {
    expect(isPlausibleNflCurrentDisplay("+3.5", "spread")).toBe(true);
    expect(isPlausibleNflCurrentDisplay("−3.5", "spread")).toBe(true);
    expect(isPlausibleNflCurrentDisplay("+3.8", "spread")).toBe(false);
    expect(isPlausibleNflCurrentDisplay("44.5", "total")).toBe(true);
    expect(isPlausibleNflCurrentDisplay("2.4", "total")).toBe(false);
  });
});
