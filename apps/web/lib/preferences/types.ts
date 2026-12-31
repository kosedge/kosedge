import type { SportKey } from "@/lib/sports";

export const ODDS_FORMATS = ["american", "decimal", "fractional"] as const;
export type OddsFormatPref = (typeof ODDS_FORMATS)[number];

export const PREFERENCE_TIMEZONES = [
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Phoenix",
  "America/Anchorage",
  "Pacific/Honolulu",
  "UTC",
] as const;
export type PreferenceTimezone = (typeof PREFERENCE_TIMEZONES)[number];

export type UserPreferenceRecord = {
  userId: string;
  sports: SportKey[];
  oddsFormat: OddsFormatPref;
  timezone: PreferenceTimezone;
  onboardingCompletedAt: string | null;
  updatedAt: string;
};

export type UserPreferenceInput = {
  sports: SportKey[];
  oddsFormat: OddsFormatPref;
  timezone: PreferenceTimezone;
  onboardingCompleted?: boolean;
};

export interface PreferenceStore {
  get(userId: string): Promise<UserPreferenceRecord | null>;
  save(
    userId: string,
    input: UserPreferenceInput,
  ): Promise<UserPreferenceRecord>;
}

/** Compile-time Prisma mapping. Runtime never writes this table. */
export const PRISMA_ODDS_FORMAT: Record<
  OddsFormatPref,
  "AMERICAN" | "DECIMAL" | "FRACTIONAL"
> = {
  american: "AMERICAN",
  decimal: "DECIMAL",
  fractional: "FRACTIONAL",
};

export const USE_PRISMA_PREFERENCE_STORE = false;
