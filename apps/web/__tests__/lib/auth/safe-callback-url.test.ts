import { describe, expect, it } from "vitest";
import { safeAuthCallbackUrl } from "@/lib/auth/safe-callback-url";

describe("safeAuthCallbackUrl", () => {
  it("keeps same-origin relative paths", () => {
    expect(safeAuthCallbackUrl("/pro/onboarding", "/pro")).toBe(
      "/pro/onboarding",
    );
    expect(safeAuthCallbackUrl("/account/billing", "/pro")).toBe(
      "/account/billing",
    );
  });

  it("rejects protocol-relative and external URLs", () => {
    expect(safeAuthCallbackUrl("//evil.example/phish", "/pro")).toBe("/pro");
    expect(safeAuthCallbackUrl("https://evil.example/", "/pro")).toBe("/pro");
    expect(safeAuthCallbackUrl("\\evil", "/pro")).toBe("/pro");
  });

  it("rejects auth loops and missing values", () => {
    expect(safeAuthCallbackUrl("/auth/signin", "/pro")).toBe("/pro");
    expect(safeAuthCallbackUrl("/auth/signup?x=1", "/pricing")).toBe(
      "/pricing",
    );
    expect(safeAuthCallbackUrl(null, "/pro")).toBe("/pro");
  });
});
