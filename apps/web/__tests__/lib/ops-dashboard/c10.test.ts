import { afterEach, describe, expect, it } from "vitest";
import { isC10ContainmentActive } from "@/lib/ops-dashboard/c10";

describe("isC10ContainmentActive", () => {
  afterEach(() => {
    delete process.env.C10_CONTAINMENT_HOLDS;
  });

  it("holds when unset (fail-closed)", () => {
    expect(isC10ContainmentActive({})).toBe(true);
  });

  it("holds for empty, garbage, and true", () => {
    expect(isC10ContainmentActive({ C10_CONTAINMENT_HOLDS: "" })).toBe(true);
    expect(isC10ContainmentActive({ C10_CONTAINMENT_HOLDS: "maybe" })).toBe(
      true,
    );
    expect(isC10ContainmentActive({ C10_CONTAINMENT_HOLDS: "true" })).toBe(
      true,
    );
    expect(isC10ContainmentActive({ C10_CONTAINMENT_HOLDS: "1" })).toBe(true);
  });

  it("clears only on exact false", () => {
    expect(isC10ContainmentActive({ C10_CONTAINMENT_HOLDS: "false" })).toBe(
      false,
    );
    expect(isC10ContainmentActive({ C10_CONTAINMENT_HOLDS: "FALSE" })).toBe(
      false,
    );
    expect(isC10ContainmentActive({ C10_CONTAINMENT_HOLDS: " false " })).toBe(
      false,
    );
  });
});
