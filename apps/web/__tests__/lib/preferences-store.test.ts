import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import {
  USE_PRISMA_PREFERENCE_STORE,
  getPreferenceStore,
  memoryPreferenceStore,
  parsePreferenceInput,
} from "@/lib/preferences";

describe("preference store", () => {
  beforeEach(() => {
    memoryPreferenceStore.clear();
  });

  it("stays on the in-memory backend", () => {
    expect(USE_PRISMA_PREFERENCE_STORE).toBe(false);
    expect(getPreferenceStore()).toBe(memoryPreferenceStore);
  });

  it("does not add a UserPreference SQL migration in this PR", () => {
    const migrationsDir = path.join(process.cwd(), "prisma/migrations");
    expect(existsSync(migrationsDir)).toBe(true);
    const names = readdirSync(migrationsDir);
    expect(names.some((n) => /user.?preference/i.test(n))).toBe(false);
  });

  it("saves and reads without a database", async () => {
    const store = getPreferenceStore();
    const saved = await store.save("user-1", {
      sports: ["nba", "mlb"],
      oddsFormat: "decimal",
      timezone: "America/Chicago",
      onboardingCompleted: true,
    });
    expect(saved.sports).toEqual(["nba", "mlb"]);
    expect(saved.oddsFormat).toBe("decimal");
    expect(saved.onboardingCompletedAt).toBeTruthy();
    await expect(store.get("user-1")).resolves.toEqual(saved);
    await expect(store.get("missing")).resolves.toBeNull();
  });

  it("rejects empty sports and unknown formats", () => {
    expect(
      parsePreferenceInput({
        sports: [],
        oddsFormat: "american",
        timezone: "UTC",
      }),
    ).toEqual({ error: "Pick at least one sport." });
    expect(
      parsePreferenceInput({
        sports: ["nba"],
        oddsFormat: "implied",
        timezone: "UTC",
      }),
    ).toEqual({
      error: "Odds format must be american, decimal, or fractional.",
    });
  });

  it("accepts a valid payload", () => {
    const parsed = parsePreferenceInput({
      sports: ["NBA", "nba", "cfb"],
      oddsFormat: "american",
      timezone: "America/New_York",
    });
    expect(parsed).toMatchObject({
      sports: ["nba", "cfb"],
      oddsFormat: "american",
      timezone: "America/New_York",
    });
  });
});
