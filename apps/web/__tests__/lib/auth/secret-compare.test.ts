import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { secretsEqual } from "@/lib/auth/secret-compare";

const SYNTHETIC = "test-synthetic-secret-not-real"; // pragma: allowlist secret

describe("Gate B secret-compare (constant-time)", () => {
  it("accepts equal synthetic secrets", () => {
    expect(secretsEqual(SYNTHETIC, SYNTHETIC)).toBe(true);
  });

  it("rejects mismatch, empty, and different lengths", () => {
    expect(secretsEqual(SYNTHETIC, "wrong-synthetic-secret-not-real")).toBe(
      false,
    );
    expect(secretsEqual("", SYNTHETIC)).toBe(false);
    expect(secretsEqual(SYNTHETIC, "")).toBe(false);
    expect(secretsEqual("short", SYNTHETIC)).toBe(false);
  });

  it("source-locks timingSafeEqual (no plain === on secrets)", () => {
    const src = readFileSync(
      path.join(process.cwd(), "lib/auth/secret-compare.ts"),
      "utf8",
    );
    expect(src).toContain("timingSafeEqual");
    expect(src).not.toMatch(/return left === right/);
    expect(src).not.toMatch(/return a === b/);
  });
});
