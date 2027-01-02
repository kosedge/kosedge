/**
 * Backend selection for per-user account data (Pro onboarding preferences and
 * the retention watchlist / alert rules / retention prefs).
 *
 * Switch: PREFERENCE_STORE = "db" | "memory" (case-insensitive).
 *   - "db": Postgres via Prisma (account DB, DATABASE_URL).
 *   - "memory": process-local in-memory store (tests, local dev without a DB).
 *   - unset/empty: "db" when DATABASE_URL is set, otherwise "memory".
 *   - any other value: "memory" (fail safe to the non-persistent store and
 *     log a warning; never guess "db").
 *
 * The unit-test setup pins PREFERENCE_STORE=memory so the suite never opens a
 * database. Production builds with DATABASE_URL use the DB store by default.
 */
export type AccountDataBackend = "db" | "memory";

export const PREFERENCE_STORE_ENV = "PREFERENCE_STORE";

export function resolveAccountDataBackend(
  env: Record<string, string | undefined> = process.env,
): AccountDataBackend {
  const raw = (env[PREFERENCE_STORE_ENV] ?? "").trim().toLowerCase();
  if (raw === "db" || raw === "memory") return raw;
  if (raw !== "") {
    console.warn(
      `[preferences] ignoring unknown ${PREFERENCE_STORE_ENV} value; using memory store`,
    );
    return "memory";
  }
  const url = env.DATABASE_URL;
  return typeof url === "string" && url.trim().length > 0 ? "db" : "memory";
}

/** Synthetic ids used by open-access preview; they are not rows in "User". */
export const NON_ACCOUNT_USER_IDS = new Set([
  "pro-preview",
  "retention-open-access-preview",
]);

export const PREFERENCES_UNAVAILABLE_MESSAGE =
  "Your saved preferences are temporarily unavailable because the account database could not be reached. Nothing was changed. Please try again in a few minutes.";

export const PREFERENCES_SAVE_UNAVAILABLE_MESSAGE =
  "We could not save your preferences because the account database could not be reached. Your previously saved preferences were not changed. Please try again in a few minutes.";

export class PreferenceStoreUnavailableError extends Error {
  readonly status = 503 as const;
  readonly code = "PREFERENCES_UNAVAILABLE" as const;
  constructor(message = PREFERENCES_UNAVAILABLE_MESSAGE) {
    super(message);
    this.name = "PreferenceStoreUnavailableError";
  }
}

export function isPreferenceStoreUnavailable(
  err: unknown,
): err is PreferenceStoreUnavailableError {
  return (
    err instanceof PreferenceStoreUnavailableError ||
    (typeof err === "object" &&
      err !== null &&
      (err as { name?: string }).name === "PreferenceStoreUnavailableError")
  );
}
