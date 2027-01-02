import { describe, expect, it } from "vitest";
import { isPublicProPath } from "@/lib/pro-public-paths";

describe("retention Pro gate", () => {
  it("does not mark retention routes as public Pro paths", () => {
    expect(isPublicProPath("/pro/retention")).toBe(false);
    expect(isPublicProPath("/pro/retention/watchlist")).toBe(false);
    expect(isPublicProPath("/pro/retention/alerts")).toBe(false);
    expect(isPublicProPath("/pro/retention/preferences")).toBe(false);
    expect(isPublicProPath("/pro/retention/report")).toBe(false);
  });
});
