// apps/web/lib/auth/authjs-logger.ts
import {
  CONNECTION_LOG_CLASS,
  PRISMA_OR_DB_LOG_CLASS,
  errorFieldsForLog,
  logger,
  redactLogText,
} from "@/lib/logger";
import { redactEmailsInText, redactTokenLikeInText } from "@/lib/sentry-scrub";

const AUTHJS_LOG_CLASS = "AuthJsError";

function asError(value: unknown): Error {
  return value instanceof Error ? value : new Error("authjs_error");
}

/**
 * Auth.js errors often embed emails or request bodies. Never emit message/stack
 * unless the shared redactor already replaced them with a Prisma/connection class.
 */
export function fieldsForAuthJsLog(error: Error): Record<string, unknown> {
  const fields = errorFieldsForLog(error);
  if (
    fields.class === PRISMA_OR_DB_LOG_CLASS ||
    fields.class === CONNECTION_LOG_CLASS
  ) {
    return fields;
  }
  return { name: error.name, class: AUTHJS_LOG_CLASS };
}

function authJsError(error: unknown, metadata?: unknown): void {
  let err = asError(error);
  if (!(error instanceof Error) && metadata instanceof Error) {
    err = metadata;
  } else if (
    !(error instanceof Error) &&
    metadata &&
    typeof metadata === "object" &&
    "error" in metadata &&
    (metadata as { error: unknown }).error instanceof Error
  ) {
    err = (metadata as { error: Error }).error;
  }
  const fields = fieldsForAuthJsLog(err);
  logger.error(
    { err: fields, surface: "authjs" },
    typeof fields.name === "string" ? fields.name : AUTHJS_LOG_CLASS,
  );
}

function redactAuthJsLine(value: string): string {
  let out = redactEmailsInText(value);
  out = redactLogText(out);
  out = out.replace(/\{[^{}]*\}/g, "[redacted]");
  out = out.replace(
    /(password|token|secret|body)\s*[:=]\s*\S+/gi,
    "$1=[redacted]",
  );
  return redactTokenLikeInText(out);
}

function authJsWarn(code: unknown): void {
  if (code instanceof Error) {
    const fields = fieldsForAuthJsLog(code);
    logger.warn(
      { err: fields, surface: "authjs" },
      typeof fields.name === "string" ? fields.name : AUTHJS_LOG_CLASS,
    );
    return;
  }
  const line =
    typeof code === "string" ? redactAuthJsLine(code) : "authjs_warn";
  logger.warn({ surface: "authjs" }, line);
}

function authJsDebug(message: unknown): void {
  if (message instanceof Error) {
    const fields = fieldsForAuthJsLog(message);
    logger.debug(
      { err: fields, surface: "authjs" },
      typeof fields.name === "string" ? fields.name : AUTHJS_LOG_CLASS,
    );
    return;
  }
  const line =
    typeof message === "string" ? redactAuthJsLine(message) : "authjs_debug";
  logger.debug({ surface: "authjs" }, line);
}

/** NextAuth `logger` override: redacting logger only, no raw error bodies. */
export const authJsLogger = {
  error(...args: unknown[]) {
    authJsError(args[0], args[1]);
  },
  warn(...args: unknown[]) {
    authJsWarn(args[0]);
  },
  debug(...args: unknown[]) {
    authJsDebug(args[0]);
  },
};
