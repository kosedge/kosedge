import { describe, expect, it } from "vitest";
import { safeAuthCallbackUrl } from "@/lib/auth/safe-callback-url";

const FALLBACK = "/pro";

describe("safeAuthCallbackUrl", () => {
  it("keeps valid same-origin paths with query and hash", () => {
    expect(safeAuthCallbackUrl("/pro/onboarding", FALLBACK)).toBe(
      "/pro/onboarding",
    );
    expect(safeAuthCallbackUrl("/account/billing", FALLBACK)).toBe(
      "/account/billing",
    );
    expect(
      safeAuthCallbackUrl("/account/billing?tab=plan#portal", FALLBACK),
    ).toBe("/account/billing?tab=plan#portal");
    expect(safeAuthCallbackUrl("/pro?from=pricing#desk", FALLBACK)).toBe(
      "/pro?from=pricing#desk",
    );
  });

  it("rejects raw and percent-encoded %09/%0A/%0D/%00/%7F", () => {
    expect(safeAuthCallbackUrl("/%09/evil.com", FALLBACK)).toBe(FALLBACK);
    expect(safeAuthCallbackUrl("/%0A/evil.com", FALLBACK)).toBe(FALLBACK);
    expect(safeAuthCallbackUrl("/%0D/evil.com", FALLBACK)).toBe(FALLBACK);
    expect(safeAuthCallbackUrl("/%00/evil.com", FALLBACK)).toBe(FALLBACK);
    expect(safeAuthCallbackUrl("/%7F/evil.com", FALLBACK)).toBe(FALLBACK);
    expect(safeAuthCallbackUrl("/\t/evil.com", FALLBACK)).toBe(FALLBACK);
    expect(safeAuthCallbackUrl("/\n/evil.com", FALLBACK)).toBe(FALLBACK);
    expect(safeAuthCallbackUrl("/\r/evil.com", FALLBACK)).toBe(FALLBACK);
    expect(safeAuthCallbackUrl("/\u0000/evil.com", FALLBACK)).toBe(FALLBACK);
    expect(safeAuthCallbackUrl("/\u007F/evil.com", FALLBACK)).toBe(FALLBACK);
  });

  it("rejects encoded slashes and backslashes (/%2F%2F, %2F%2F, /%5C, %5C%5C)", () => {
    expect(safeAuthCallbackUrl("/%2F%2Fevil.com", FALLBACK)).toBe(FALLBACK);
    expect(safeAuthCallbackUrl("%2F%2Fevil.com", FALLBACK)).toBe(FALLBACK);
    expect(safeAuthCallbackUrl("/%5Cevil.com", FALLBACK)).toBe(FALLBACK);
    expect(safeAuthCallbackUrl("%5C%5Cevil.com", FALLBACK)).toBe(FALLBACK);
  });

  it("rejects double encoding", () => {
    expect(safeAuthCallbackUrl("/%252F%252Fevil.com", FALLBACK)).toBe(FALLBACK);
    expect(safeAuthCallbackUrl("/%2509/evil.com", FALLBACK)).toBe(FALLBACK);
    expect(safeAuthCallbackUrl("%252F%252Fevil.com", FALLBACK)).toBe(FALLBACK);
    expect(safeAuthCallbackUrl("/%255Cevil.com", FALLBACK)).toBe(FALLBACK);
  });

  it("rejects leading, trailing and inner whitespace", () => {
    expect(safeAuthCallbackUrl(" /pro", FALLBACK)).toBe(FALLBACK);
    expect(safeAuthCallbackUrl("/pro ", FALLBACK)).toBe(FALLBACK);
    expect(safeAuthCallbackUrl("/pro /dash", FALLBACK)).toBe(FALLBACK);
    expect(safeAuthCallbackUrl("/pro%20onboarding", FALLBACK)).toBe(FALLBACK);
  });

  it("rejects javascript: and data:", () => {
    expect(safeAuthCallbackUrl("javascript:alert(1)", FALLBACK)).toBe(FALLBACK);
    expect(safeAuthCallbackUrl("data:text/html,hi", FALLBACK)).toBe(FALLBACK);
  });

  it("rejects absolute URLs", () => {
    expect(safeAuthCallbackUrl("https://evil.com/", FALLBACK)).toBe(FALLBACK);
    expect(safeAuthCallbackUrl("http://evil.com/phish", FALLBACK)).toBe(
      FALLBACK,
    );
    expect(safeAuthCallbackUrl("https://kosedge.invalid/pro", FALLBACK)).toBe(
      FALLBACK,
    );
  });

  it("rejects look-alike hosts (kosedge.com.evil.com, kosedge.com@evil.com)", () => {
    expect(safeAuthCallbackUrl("https://kosedge.com.evil.com/", FALLBACK)).toBe(
      FALLBACK,
    );
    expect(safeAuthCallbackUrl("https://kosedge.com@evil.com/", FALLBACK)).toBe(
      FALLBACK,
    );
    expect(safeAuthCallbackUrl("//kosedge.com.evil.com/", FALLBACK)).toBe(
      FALLBACK,
    );
    expect(safeAuthCallbackUrl("//kosedge.com@evil.com/", FALLBACK)).toBe(
      FALLBACK,
    );
  });

  it("rejects /..//evil.com", () => {
    expect(safeAuthCallbackUrl("/..//evil.com", FALLBACK)).toBe(FALLBACK);
  });

  it("rejects //host, /\\host, \\\\host", () => {
    expect(safeAuthCallbackUrl("//evil.com", FALLBACK)).toBe(FALLBACK);
    expect(safeAuthCallbackUrl("/\\evil.com", FALLBACK)).toBe(FALLBACK);
    expect(safeAuthCallbackUrl("\\\\evil.com", FALLBACK)).toBe(FALLBACK);
  });

  it("rejects protocol-relative and external URLs", () => {
    expect(safeAuthCallbackUrl("//evil.example/phish", FALLBACK)).toBe(
      FALLBACK,
    );
    expect(safeAuthCallbackUrl("https://evil.example/", FALLBACK)).toBe(
      FALLBACK,
    );
    expect(safeAuthCallbackUrl("\\evil", FALLBACK)).toBe(FALLBACK);
  });

  it("rejects auth loops and missing values", () => {
    expect(safeAuthCallbackUrl("/auth/signin", FALLBACK)).toBe(FALLBACK);
    expect(safeAuthCallbackUrl("/auth/signup?x=1", "/pricing")).toBe(
      "/pricing",
    );
    expect(safeAuthCallbackUrl(null, FALLBACK)).toBe(FALLBACK);
  });
});
