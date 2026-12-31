import { describe, expect, it } from "vitest";
import bcrypt from "bcryptjs";
import { REGISTER_ENUMERATION_MIN_RESPONSE_MS } from "@/lib/auth/enumeration";
import { BCRYPT_COST } from "@/lib/auth/password";

const SAMPLE_COUNT = 11;
const PASSWORD = "password123";

type Stats = {
  n: number;
  p50: number;
  p95: number;
  max: number;
};

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(
    sorted.length - 1,
    Math.ceil((p / 100) * sorted.length) - 1,
  );
  return sorted[idx] ?? 0;
}

function summarize(samples: number[]): Stats {
  const sorted = [...samples].sort((a, b) => a - b);
  return {
    n: sorted.length,
    p50: Number(percentile(sorted, 50).toFixed(1)),
    p95: Number(percentile(sorted, 95).toFixed(1)),
    max: Number((sorted[sorted.length - 1] ?? 0).toFixed(1)),
  };
}

async function timeMs(work: () => Promise<void>): Promise<number> {
  const started = performance.now();
  await work();
  return performance.now() - started;
}

/**
 * Repeatable bcrypt-cost-12 measurement for the register floor.
 * New-email path: hash + in-process create stand-in.
 * Existing-email path: hash + lookup stand-in.
 * Live Postgres create is not used (no DB in this suite).
 */
describe("register enumeration timing measurement", () => {
  it("records p50/p95/max and keeps the floor above new-email max", async () => {
    const newSamples: number[] = [];
    const existingSamples: number[] = [];

    for (let i = 0; i < SAMPLE_COUNT; i++) {
      newSamples.push(
        await timeMs(async () => {
          const hashed = await bcrypt.hash(PASSWORD, BCRYPT_COST);
          await Promise.resolve({ id: "user-1", password: hashed });
        }),
      );
      existingSamples.push(
        await timeMs(async () => {
          await bcrypt.hash(PASSWORD, BCRYPT_COST);
          await Promise.resolve({ id: "existing" });
        }),
      );
    }

    const newPath = summarize(newSamples);
    const existingPath = summarize(existingSamples);
    console.log(
      JSON.stringify({
        bcryptCost: BCRYPT_COST,
        newPath,
        existingPath,
        chosenFloorMs: REGISTER_ENUMERATION_MIN_RESPONSE_MS,
      }),
    );

    expect(REGISTER_ENUMERATION_MIN_RESPONSE_MS).toBeGreaterThanOrEqual(
      Math.ceil(newPath.max),
    );
    expect(newPath.n).toBe(SAMPLE_COUNT);
    expect(existingPath.n).toBe(SAMPLE_COUNT);
  }, 60_000);
});
