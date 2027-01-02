import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import {
  getPreferenceStore,
  resolveAccountDataBackend,
  memoryPreferenceStore,
  parsePreferenceInput,
} from "@/lib/preferences";

describe("preference store", () => {
  beforeEach(() => {
    memoryPreferenceStore.clear();
  });

  it("uses the in-memory backend when PREFERENCE_STORE=memory (unit tests)", () => {
    expect(resolveAccountDataBackend({ PREFERENCE_STORE: "memory" })).toBe(
      "memory",
    );
    expect(getPreferenceStore()).toBe(memoryPreferenceStore);
  });

  it("defaults to the memory backend when no switch is given, even with DATABASE_URL set", () => {
    expect(
      resolveAccountDataBackend({
        DATABASE_URL: "postgresql://example.invalid/db",
      }),
    ).toBe("memory");
    for (const value of ["", "  "]) {
      expect(
        resolveAccountDataBackend({
          PREFERENCE_STORE: value,
          DATABASE_URL: "postgresql://example.invalid/db",
        }),
      ).toBe("memory");
    }
    expect(
      resolveAccountDataBackend({
        PREFERENCE_STORE: "db",
        DATABASE_URL: "postgresql://example.invalid/db",
      }),
    ).toBe("db");
    expect(resolveAccountDataBackend({})).toBe("memory");
    expect(
      resolveAccountDataBackend({
        PREFERENCE_STORE: "memory",
        DATABASE_URL: "postgresql://example.invalid/db",
      }),
    ).toBe("memory");
    expect(resolveAccountDataBackend({ PREFERENCE_STORE: "db" })).toBe("db");
    expect(
      resolveAccountDataBackend({
        PREFERENCE_STORE: "postgres",
        DATABASE_URL: "postgresql://example.invalid/db",
      }),
    ).toBe("memory");
  });

  it("ships a UserPreference migration with a cascading FK to User", () => {
    const migrationsDir = path.join(process.cwd(), "prisma/migrations");
    expect(existsSync(migrationsDir)).toBe(true);
    const names = readdirSync(migrationsDir);
    const pref = names.find((n) => /user.?preference/i.test(n));
    expect(pref).toBeTruthy();
    const sql = readFileSync(
      path.join(migrationsDir, pref!, "migration.sql"),
      "utf8",
    );
    expect(sql).toContain('CREATE TABLE "UserPreference"');
    expect(sql).toContain('CREATE TYPE "OddsFormat"');
    expect(sql).toMatch(
      /FOREIGN KEY \("userId"\) REFERENCES "User"\("id"\) ON DELETE CASCADE/,
    );
    const fk = names.find((n) => /retention.?user.?fk/i.test(n));
    expect(fk).toBeTruthy();
    const fkSql = readFileSync(
      path.join(migrationsDir, fk!, "migration.sql"),
      "utf8",
    );
    for (const t of [
      "RetentionWatchlistItem",
      "RetentionAlertRule",
      "UserRetentionPrefs",
    ]) {
      expect(fkSql).toContain(
        'ALTER TABLE "' + t + '" ADD CONSTRAINT "' + t + '_userId_fkey"',
      );
    }
    expect(fkSql.match(/ON DELETE CASCADE ON UPDATE CASCADE;/g)?.length).toBe(
      3,
    );
    const statements = fkSql
      .split(String.fromCharCode(10))
      .filter((line) => line.trim() && !line.trim().startsWith("--"));
    expect(statements[0]).toBe("SET lock_timeout = '5s';");
    expect(fkSql).toContain("RAISE EXCEPTION 'retention_user_fk:");
    expect(fkSql.toUpperCase()).not.toContain("DELETE FROM");
    expect(fkSql.toUpperCase()).not.toContain("TRUNCATE");
    expect(fkSql.toUpperCase()).not.toContain("DROP TABLE");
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
