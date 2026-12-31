import { logger } from "@/lib/logger";

/**
 * Fail-closed copy when the account database is unreachable.
 * Never include connection strings, Prisma codes, emails, or row data.
 */

export const ACCOUNT_UNAVAILABLE_COPY =
  "Account service is temporarily unavailable. Please try again later.";

export const ACCOUNT_UNAVAILABLE_CODE = "ACCOUNT_UNAVAILABLE";

const PRISMA_UNAVAILABLE_CODES = new Set([
  "P1000",
  "P1001",
  "P1002",
  "P1017",
  "P2024",
]);

export function isAccountDatabaseUnavailable(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code =
    "code" in error && typeof error.code === "string" ? error.code : "";
  if (PRISMA_UNAVAILABLE_CODES.has(code)) return true;

  const message =
    error instanceof Error
      ? error.message
      : "message" in error && typeof error.message === "string"
        ? error.message
        : "";
  if (!message) return false;
  if (
    message.includes(
      "DATABASE_URL is required at runtime for Prisma operations.",
    )
  ) {
    return true;
  }
  if (/can't reach database server/i.test(message)) return true;
  if (/connection terminated unexpectedly/i.test(message)) return true;
  if (/server has closed the connection/i.test(message)) return true;
  return false;
}

/** Client-side: map HTTP failures without echoing server internals. */
export function accountActionErrorMessage(
  status: number,
  fallback: string,
): string {
  if (status >= 500) return ACCOUNT_UNAVAILABLE_COPY;
  return fallback;
}

/**
 * Server-side outage signal. Logs a stable code + optional Prisma code.
 * Never logs messages, stacks, emails, or query args.
 */
export function logAccountDatabaseOutage(
  surface: string,
  error?: unknown,
): void {
  const prismaCode =
    error &&
    typeof error === "object" &&
    "code" in error &&
    typeof error.code === "string" &&
    /^P\d{4}$/.test(error.code)
      ? error.code
      : undefined;
  logger.error(
    {
      code: ACCOUNT_UNAVAILABLE_CODE,
      class: "AccountDatabaseUnavailable",
      surface,
      ...(prismaCode ? { prismaCode } : {}),
    },
    ACCOUNT_UNAVAILABLE_CODE,
  );
}
