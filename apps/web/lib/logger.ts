// apps/web/lib/logger.ts
import pino from "pino";

const isDevelopment = process.env.NODE_ENV === "development";

export const logger = pino({
  level: process.env.LOG_LEVEL || (isDevelopment ? "debug" : "info"),
  transport: isDevelopment
    ? {
        target: "pino-pretty",
        options: {
          colorize: true,
          translateTime: "HH:MM:ss Z",
          ignore: "pid,hostname",
        },
      }
    : undefined,
  formatters: {
    level: (label) => {
      return { level: label.toUpperCase() };
    },
  },
  base: {
    env: process.env.NODE_ENV,
  },
});

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

function redactEmails(value: string): string {
  return value.replace(EMAIL_RE, "[redacted]");
}

/** Stable log class for Prisma client + DB driver errors (not ACCOUNT_UNAVAILABLE). */
export const PRISMA_OR_DB_LOG_CLASS = "PrismaOrDbError";

/** Stable log class for Node connection failures (host/port/URL never logged). */
export const CONNECTION_LOG_CLASS = "ConnectionError";

/** Max errors visited when walking `error.cause` (root counts as 1). */
export const CAUSE_CHAIN_MAX_DEPTH = 8;

const PRISMA_CLIENT_ERROR_NAMES = new Set([
  "PrismaClientKnownRequestError",
  "PrismaClientUnknownRequestError",
  "PrismaClientRustPanicError",
  "PrismaClientInitializationError",
  "PrismaClientValidationError",
]);

const DB_DRIVER_ERROR_NAMES = new Set(["DatabaseError", "DriverAdapterError"]);

const CONNECTION_CODES = new Set(["ECONNREFUSED", "ENOTFOUND", "ETIMEDOUT"]);

function prismaCodeOf(error: Error): string | undefined {
  if (!("code" in error) || typeof error.code !== "string") return undefined;
  return /^P\d{4}$/.test(error.code) ? error.code : undefined;
}

function constructorNameOf(error: Error): string {
  return error.constructor?.name ?? "";
}

function isPrismaClientError(error: Error): boolean {
  if (PRISMA_CLIENT_ERROR_NAMES.has(error.name)) return true;
  if (PRISMA_CLIENT_ERROR_NAMES.has(constructorNameOf(error))) return true;
  if (
    "clientVersion" in error &&
    typeof (error as { clientVersion?: unknown }).clientVersion === "string"
  ) {
    return true;
  }
  return false;
}

function isDbDriverError(error: Error): boolean {
  if (DB_DRIVER_ERROR_NAMES.has(error.name)) return true;
  if (DB_DRIVER_ERROR_NAMES.has(constructorNameOf(error))) return true;
  const rec = error as unknown as { severity?: unknown; code?: unknown };
  return typeof rec.severity === "string" && typeof rec.code === "string";
}

function isPrismaOrDbTransportError(error: Error): boolean {
  if (prismaCodeOf(error)) return true;
  const message = error.message;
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

function isPrismaOrDbError(error: Error): boolean {
  return (
    isPrismaClientError(error) ||
    isDbDriverError(error) ||
    isPrismaOrDbTransportError(error)
  );
}

/**
 * Walk `error.cause` up to CAUSE_CHAIN_MAX_DEPTH. Cycle-safe.
 * Non-Error causes stop the walk.
 */
export function errorsInCauseChain(
  error: Error,
  maxDepth: number = CAUSE_CHAIN_MAX_DEPTH,
): Error[] {
  const chain: Error[] = [];
  const seen = new Set<Error>();
  let current: unknown = error;
  let depth = 0;
  while (current instanceof Error && depth < maxDepth && !seen.has(current)) {
    seen.add(current);
    chain.push(current);
    current = current.cause;
    depth += 1;
  }
  return chain;
}

function connectionCodeOf(error: Error): string | undefined {
  if ("code" in error && typeof error.code === "string") {
    if (CONNECTION_CODES.has(error.code)) return error.code;
  }
  for (const code of CONNECTION_CODES) {
    if (error.message.includes(code)) return code;
  }
  return undefined;
}

function isConnectionError(error: Error): boolean {
  return connectionCodeOf(error) !== undefined;
}

function prismaOrDbInChain(error: Error): Error | undefined {
  return errorsInCauseChain(error).find(isPrismaOrDbError);
}

function connectionInChain(error: Error): Error | undefined {
  return errorsInCauseChain(error).find(isConnectionError);
}

function logLineForError(
  error: Error,
  fields: Record<string, unknown>,
): string {
  if (fields.class === PRISMA_OR_DB_LOG_CLASS) {
    return typeof fields.name === "string"
      ? fields.name
      : PRISMA_OR_DB_LOG_CLASS;
  }
  if (fields.class === CONNECTION_LOG_CLASS) {
    return typeof fields.code === "string" ? fields.code : CONNECTION_LOG_CLASS;
  }
  return redactEmails(error.message);
}

/**
 * Fields safe to emit.
 * Prisma client classes and DB driver errors: class name, P-code if any, stable
 * code. Never message, stack, meta, or query args.
 * Nested Prisma/driver errors on `error.cause` (bounded, cycle-safe) are
 * treated the same as a top-level Prisma/driver error.
 * Connection codes ECONNREFUSED / ENOTFOUND / ETIMEDOUT: code only — never
 * host, port, or connection string.
 * ACCOUNT_UNAVAILABLE stays on logAccountDatabaseOutage — do not emit it here.
 */
export function errorFieldsForLog(error: Error): Record<string, unknown> {
  const prismaErr = prismaOrDbInChain(error);
  if (prismaErr) {
    return {
      name: prismaErr.name,
      class: PRISMA_OR_DB_LOG_CLASS,
      ...(prismaCodeOf(prismaErr) ? { code: prismaCodeOf(prismaErr) } : {}),
    };
  }
  const connErr = connectionInChain(error);
  if (connErr) {
    return {
      name: connErr.name,
      class: CONNECTION_LOG_CLASS,
      code: connectionCodeOf(connErr),
    };
  }
  return {
    name: error.name,
    message: redactEmails(error.message),
    ...(error.stack ? { stack: redactEmails(error.stack) } : {}),
  };
}

// Helper functions for structured logging
export const logError = (error: Error, context?: Record<string, unknown>) => {
  const fields = errorFieldsForLog(error);
  logger.error(
    {
      err: fields,
      ...context,
    },
    logLineForError(error, fields),
  );
};

export const logInfo = (message: string, context?: Record<string, unknown>) => {
  logger.info(context, message);
};

export const logWarn = (message: string, context?: Record<string, unknown>) => {
  logger.warn(context, message);
};

export const logDebug = (
  message: string,
  context?: Record<string, unknown>,
) => {
  logger.debug(context, message);
};
