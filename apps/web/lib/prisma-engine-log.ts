// apps/web/lib/prisma-engine-log.ts
import { logger, PRISMA_OR_DB_LOG_CLASS } from "@/lib/logger";

/** Production Prisma client log: event-based warn/error only. Never query/params/stdout. */
export const PRISMA_PRODUCTION_LOG = [
  { emit: "event" as const, level: "warn" as const },
  { emit: "event" as const, level: "error" as const },
];

export type PrismaEngineLogEvent = {
  message?: string;
  query?: string;
  params?: string;
  target?: string;
};

/**
 * Route Prisma engine warn/error events through the redacting logger.
 * Never emit message, query, or params (they can carry SQL and bind values).
 */
export function logPrismaEngineEvent(
  level: "warn" | "error",
  event: PrismaEngineLogEvent,
): void {
  const payload = {
    class: PRISMA_OR_DB_LOG_CLASS,
    name: "PrismaEngineLog",
    level,
    ...(typeof event.target === "string" ? { target: event.target } : {}),
  };
  if (level === "error") {
    logger.error(payload, "PrismaEngineLog");
  } else {
    logger.warn(payload, "PrismaEngineLog");
  }
}

export function attachPrismaEngineLog(client: {
  $on(
    eventType: string,
    callback: (event: PrismaEngineLogEvent) => void,
  ): unknown;
}): void {
  client.$on("warn", (event) => logPrismaEngineEvent("warn", event));
  client.$on("error", (event) => logPrismaEngineEvent("error", event));
}
