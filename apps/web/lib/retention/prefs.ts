import { SPORTS, type SportKey } from "@/lib/sports";
import { RetentionValidationError } from "./errors";
import type {
  RetentionDigestDay,
  UpsertRetentionPrefsInput,
  UserRetentionPrefs,
} from "./types";
import { RETENTION_DIGEST_DAYS } from "./types";

const SPORT_KEYS = new Set<string>(SPORTS.map((s) => s.key));

export const DEFAULT_RETENTION_PREFS = {
  timezone: "America/New_York",
  weeklyDigestDay: "monday" as RetentionDigestDay,
  weeklyDigestHour: 8,
  alertLineMoves: true,
  alertGameStarts: true,
  alertNewInsights: true,
  defaultSportKey: "cfb" as SportKey,
};

const IANA_TZ = /^[A-Za-z0-9_+\-]+(?:\/[A-Za-z0-9_+\-]+)+$/;

export function isSportKey(value: string): value is SportKey {
  return SPORT_KEYS.has(value);
}

export function isDigestDay(value: string): value is RetentionDigestDay {
  return (RETENTION_DIGEST_DAYS as readonly string[]).includes(value);
}

export function defaultPrefsFor(
  userId: string,
  now = new Date(),
): UserRetentionPrefs {
  const iso = now.toISOString();
  return {
    id: `prefs_${userId}`,
    userId,
    ...DEFAULT_RETENTION_PREFS,
    createdAt: iso,
    updatedAt: iso,
  };
}

export function validatePrefsPatch(
  input: UpsertRetentionPrefsInput,
): UpsertRetentionPrefsInput {
  const next: UpsertRetentionPrefsInput = {};

  if (input.timezone !== undefined) {
    const tz = input.timezone.trim();
    if (!IANA_TZ.test(tz) || tz.length > 64) {
      throw new RetentionValidationError(
        "timezone must be an IANA name such as America/New_York",
      );
    }
    try {
      Intl.DateTimeFormat("en-US", { timeZone: tz });
    } catch {
      throw new RetentionValidationError(`unknown timezone: ${tz}`);
    }
    next.timezone = tz;
  }

  if (input.weeklyDigestDay !== undefined) {
    if (!isDigestDay(input.weeklyDigestDay)) {
      throw new RetentionValidationError("weeklyDigestDay is not a weekday");
    }
    next.weeklyDigestDay = input.weeklyDigestDay;
  }

  if (input.weeklyDigestHour !== undefined) {
    if (
      !Number.isInteger(input.weeklyDigestHour) ||
      input.weeklyDigestHour < 0 ||
      input.weeklyDigestHour > 23
    ) {
      throw new RetentionValidationError("weeklyDigestHour must be 0–23");
    }
    next.weeklyDigestHour = input.weeklyDigestHour;
  }

  if (input.alertLineMoves !== undefined) {
    next.alertLineMoves = Boolean(input.alertLineMoves);
  }
  if (input.alertGameStarts !== undefined) {
    next.alertGameStarts = Boolean(input.alertGameStarts);
  }
  if (input.alertNewInsights !== undefined) {
    next.alertNewInsights = Boolean(input.alertNewInsights);
  }

  if (input.defaultSportKey !== undefined) {
    if (!isSportKey(input.defaultSportKey)) {
      throw new RetentionValidationError(
        "defaultSportKey is not a known sport",
      );
    }
    next.defaultSportKey = input.defaultSportKey;
  }

  return next;
}
