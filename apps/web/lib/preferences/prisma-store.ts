import { prisma } from "@/lib/db";
import type { SportKey } from "@/lib/sports";
import { SPORTS } from "@/lib/sports";
import {
  NON_ACCOUNT_USER_IDS,
  PREFERENCES_SAVE_UNAVAILABLE_MESSAGE,
  PreferenceStoreUnavailableError,
} from "./backend";
import type {
  OddsFormatPref,
  PreferenceStore,
  PreferenceTimezone,
  UserPreferenceInput,
  UserPreferenceRecord,
} from "./types";
import {
  ODDS_FORMATS,
  PREFERENCE_TIMEZONES,
  PRISMA_ODDS_FORMAT,
} from "./types";

const SPORT_KEYS = new Set<string>(SPORTS.map((s) => s.key));

type DbOddsFormat = "AMERICAN" | "DECIMAL" | "FRACTIONAL";

const FROM_PRISMA_ODDS_FORMAT: Record<DbOddsFormat, OddsFormatPref> = {
  AMERICAN: "american",
  DECIMAL: "decimal",
  FRACTIONAL: "fractional",
};

type Row = {
  userId: string;
  sports: string[];
  oddsFormat: DbOddsFormat;
  timezone: string;
  onboardingCompletedAt: Date | null;
  updatedAt: Date;
};

function toRecord(row: Row): UserPreferenceRecord {
  const tz = (PREFERENCE_TIMEZONES as readonly string[]).includes(row.timezone)
    ? (row.timezone as PreferenceTimezone)
    : "America/New_York";
  const odds = FROM_PRISMA_ODDS_FORMAT[row.oddsFormat] ?? "american";
  if (!(ODDS_FORMATS as readonly string[]).includes(odds)) {
    throw new PreferenceStoreUnavailableError();
  }
  return {
    userId: row.userId,
    sports: row.sports.filter((s): s is SportKey => SPORT_KEYS.has(s)),
    oddsFormat: odds,
    timezone: tz,
    onboardingCompletedAt: row.onboardingCompletedAt
      ? row.onboardingCompletedAt.toISOString()
      : null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function unavailable(op: "read" | "save", err: unknown): never {
  // Log the error class only; never the connection string or row contents.
  const name = err instanceof Error ? err.name : typeof err;
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? String((err as { code?: unknown }).code)
      : "";
  console.error(
    `[preferences] db ${op} failed (${name}${code ? " " + code : ""})`,
  );
  throw new PreferenceStoreUnavailableError(
    op === "save" ? PREFERENCES_SAVE_UNAVAILABLE_MESSAGE : undefined,
  );
}

/**
 * Postgres-backed preference store (table "UserPreference"). Every query is
 * keyed by the signed-in user's id, which is unique in the table, so one
 * user can never read or write another user's row.
 */
export class PrismaPreferenceStore implements PreferenceStore {
  readonly impl = "db" as const;

  async get(userId: string): Promise<UserPreferenceRecord | null> {
    if (!userId || NON_ACCOUNT_USER_IDS.has(userId)) return null;
    try {
      const row = await prisma.userPreference.findUnique({ where: { userId } });
      return row ? toRecord(row as Row) : null;
    } catch (err) {
      if (err instanceof PreferenceStoreUnavailableError) throw err;
      return unavailable("read", err);
    }
  }

  async save(
    userId: string,
    input: UserPreferenceInput,
  ): Promise<UserPreferenceRecord> {
    if (!userId || NON_ACCOUNT_USER_IDS.has(userId)) {
      throw new PreferenceStoreUnavailableError(
        "Preferences can only be saved for a signed-in account.",
      );
    }
    const now = new Date();
    const complete = input.onboardingCompleted !== false;
    try {
      const existing = complete
        ? null
        : await prisma.userPreference.findUnique({
            where: { userId },
            select: { onboardingCompletedAt: true },
          });
      const onboardingCompletedAt = complete
        ? now
        : (existing?.onboardingCompletedAt ?? null);
      const data = {
        sports: [...input.sports],
        oddsFormat: PRISMA_ODDS_FORMAT[input.oddsFormat],
        timezone: input.timezone,
        onboardingCompletedAt,
      };
      const row = await prisma.userPreference.upsert({
        where: { userId },
        create: { userId, ...data },
        update: data,
      });
      return toRecord(row as Row);
    } catch (err) {
      return unavailable("save", err);
    }
  }
}

export const prismaPreferenceStore = new PrismaPreferenceStore();
