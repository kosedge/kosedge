import { memoryPreferenceStore } from "./memory-store";
import { USE_PRISMA_PREFERENCE_STORE, type PreferenceStore } from "./types";

export {
  ODDS_FORMATS,
  PREFERENCE_TIMEZONES,
  PRISMA_ODDS_FORMAT,
  USE_PRISMA_PREFERENCE_STORE,
  type OddsFormatPref,
  type PreferenceStore,
  type PreferenceTimezone,
  type UserPreferenceInput,
  type UserPreferenceRecord,
} from "./types";
export {
  MemoryPreferenceStore,
  memoryPreferenceStore,
  parsePreferenceInput,
} from "./memory-store";

/**
 * Preferences backend for Pro onboarding / dashboard.
 * Hard-locked to the in-memory store. Prisma UserPreference is schema-only
 * until the post–2027-01-04 account-DB restore migration batch (CoS 2026-12-31).
 */
export function getPreferenceStore(): PreferenceStore {
  if (USE_PRISMA_PREFERENCE_STORE) {
    throw new Error(
      "Prisma preference writes are disabled. UserPreference is additive schema only.",
    );
  }
  return memoryPreferenceStore;
}
