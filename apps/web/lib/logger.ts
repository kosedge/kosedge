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

function prismaCodeOf(error: Error): string | undefined {
  if (!("code" in error) || typeof error.code !== "string") return undefined;
  return /^P\d{4}$/.test(error.code) ? error.code : undefined;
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

/** Fields safe to emit. Prisma/DB transport errors: code + class only. */
export function errorFieldsForLog(error: Error): Record<string, unknown> {
  if (isPrismaOrDbTransportError(error)) {
    return {
      name: error.name,
      class: "AccountDatabaseUnavailable",
      ...(prismaCodeOf(error) ? { code: prismaCodeOf(error) } : {}),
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
  logger.error(
    {
      err: errorFieldsForLog(error),
      ...context,
    },
    isPrismaOrDbTransportError(error)
      ? error.name
      : redactEmails(error.message),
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
