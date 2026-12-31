import { describe, expect, it } from "vitest";
import { readTrustedClientIp } from "@/lib/auth/request-ip";

describe("readTrustedClientIp", () => {
  it("prefers x-real-ip over forwarded headers", () => {
    const headers = new Headers({
      "x-real-ip": "203.0.113.10",
      "x-vercel-forwarded-for": "198.51.100.1",
      "cf-connecting-ip": "192.0.2.1",
      "x-forwarded-for": "10.0.0.1, 10.0.0.2",
    });
    expect(readTrustedClientIp(headers)).toBe("203.0.113.10");
  });

  it("uses x-vercel-forwarded-for when x-real-ip is absent", () => {
    const headers = new Headers({
      "x-vercel-forwarded-for": "198.51.100.9, 10.0.0.1",
      "cf-connecting-ip": "192.0.2.1",
      "x-forwarded-for": "10.0.0.1",
    });
    expect(readTrustedClientIp(headers)).toBe("198.51.100.9");
  });

  it("falls back to cf-connecting-ip, then left-most x-forwarded-for", () => {
    expect(
      readTrustedClientIp(
        new Headers({
          "cf-connecting-ip": "192.0.2.8",
          "x-forwarded-for": "10.0.0.1",
        }),
      ),
    ).toBe("192.0.2.8");
    expect(
      readTrustedClientIp(
        new Headers({ "x-forwarded-for": "10.0.0.9, 10.1.1.1" }),
      ),
    ).toBe("10.0.0.9");
  });
});
