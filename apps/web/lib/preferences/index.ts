import { resolveAccountDataBackend } from "./backend";
import { memoryPreferenceStore } from "./memory-store";
import { prismaPreferenceStore } from "./prisma-store";
import type { PreferenceStore } from "./types";

export {
  ODDS_FORMATS,
  PREFERENCE_TIMEZONES,
  PRISMA_ODDS_FORMAT,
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
export { PrismaPreferenceStore, prismaPreferenceStore } from "./prisma-store";
export {
  PREFERENCES_SAVE_UNAVAILABLE_MESSAGE,
  PREFERENCES_UNAVAILABLE_MESSAGE,
  PreferenceStoreUnavailableError,
  isPreferenceStoreUnavailable,
  resolveAccountDataBackend,
  type AccountDataBackend,
} from "./backend";

/**
 * True when the DB store is selected for this process. Replaces the old
 * compile-time lock (USE_PRISMA_PREFERENCE_STORE = false).
 */
export function isPrismaPreferenceStoreEnabled(): boolean {
  return resolveAccountDataBackend() === "db";
}

/**
 * Preferences backend for Pro onboarding / dashboard.
 * DB (table "UserPreference") by default when DATABASE_URL is set; memory
 * when PREFERENCE_STORE=memory or no DATABASE_URL. See ./backend.ts.
 */
export function getPreferenceStore(): PreferenceStore & { impl?: "db" | "memory" } {
  if (resolveAccountDataBackend() === "db") {
    return prismaPreferenceStore;
  }
  return memoryPreferenceStore;
}

export function getPreferenceStoreImpl(): "db" | "memory" {
  return resolveAccountDataBackend();
}
