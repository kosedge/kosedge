import type { SportKey } from "@/lib/sports";
import { SPORTS } from "@/lib/sports";
import type {
  PreferenceStore,
  PreferenceTimezone,
  UserPreferenceInput,
  UserPreferenceRecord,
  OddsFormatPref,
} from "./types";
import { ODDS_FORMATS, PREFERENCE_TIMEZONES } from "./types";

const SPORT_KEYS = new Set<SportKey>(SPORTS.map((s) => s.key));

function isSportKey(value: string): value is SportKey {
  return SPORT_KEYS.has(value as SportKey);
}

export function parsePreferenceInput(
  raw: unknown,
): UserPreferenceInput | { error: string } {
  if (raw == null || typeof raw !== "object") {
    return { error: "Preferences must be an object." };
  }
  const body = raw as Record<string, unknown>;
  if (!Array.isArray(body.sports)) {
    return { error: "Pick at least one sport as an array of sport keys." };
  }
  const sports = body.sports
    .map((s) => String(s).trim().toLowerCase())
    .filter(isSportKey);
  if (sports.length === 0) {
    return { error: "Pick at least one sport." };
  }
  const uniqueSports = [...new Set(sports)];
  const oddsFormat = String(body.oddsFormat ?? "")
    .trim()
    .toLowerCase() as OddsFormatPref;
  if (!ODDS_FORMATS.includes(oddsFormat)) {
    return { error: "Odds format must be american, decimal, or fractional." };
  }
  const timezone = String(body.timezone ?? "").trim() as PreferenceTimezone;
  if (!PREFERENCE_TIMEZONES.includes(timezone)) {
    return { error: "Timezone is not in the supported list." };
  }
  return {
    sports: uniqueSports,
    oddsFormat,
    timezone,
    onboardingCompleted: body.onboardingCompleted !== false,
  };
}

export class MemoryPreferenceStore implements PreferenceStore {
  private readonly records = new Map<string, UserPreferenceRecord>();

  async get(userId: string): Promise<UserPreferenceRecord | null> {
    return this.records.get(userId) ?? null;
  }

  async save(
    userId: string,
    input: UserPreferenceInput,
  ): Promise<UserPreferenceRecord> {
    const now = new Date().toISOString();
    const existing = this.records.get(userId);
    const completed =
      input.onboardingCompleted === false
        ? (existing?.onboardingCompletedAt ?? null)
        : now;
    const record: UserPreferenceRecord = {
      userId,
      sports: [...input.sports],
      oddsFormat: input.oddsFormat,
      timezone: input.timezone,
      onboardingCompletedAt: completed,
      updatedAt: now,
    };
    this.records.set(userId, record);
    return record;
  }

  /** Test helper — never used by production request handlers. */
  clear(): void {
    this.records.clear();
  }
}

export const memoryPreferenceStore = new MemoryPreferenceStore();
