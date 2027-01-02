import { describe, expect, it, vi } from "vitest";
import { PRISMA_OR_DB_LOG_CLASS, logger } from "@/lib/logger";
import {
  PRISMA_PRODUCTION_LOG,
  attachPrismaEngineLog,
  logPrismaEngineEvent,
} from "@/lib/prisma-engine-log";

const EMAIL = "pat@example.com";
const PARAMS = `["${EMAIL}",123]`;
const QUERY = `SELECT * FROM User WHERE email = $1 /* ${EMAIL} */`;
const MESSAGE = `query ${QUERY} params ${PARAMS}`;

function assertNoSqlLeak(dumped: string) {
  expect(dumped).not.toContain(EMAIL);
  expect(dumped).not.toContain(PARAMS);
  expect(dumped).not.toContain("SELECT");
  expect(dumped).not.toContain("WHERE email");
  expect(dumped).not.toContain(QUERY);
  expect(dumped).not.toContain(MESSAGE);
}

describe("PRISMA_PRODUCTION_LOG", () => {
  it("is event-based warn and error only (never query, never stdout)", () => {
    expect(PRISMA_PRODUCTION_LOG).toEqual([
      { emit: "event", level: "warn" },
      { emit: "event", level: "error" },
    ]);
    for (const entry of PRISMA_PRODUCTION_LOG) {
      expect(entry.emit).toBe("event");
      expect(entry.level).not.toBe("query");
      expect(entry.level).not.toBe("info");
    }
    const levels = PRISMA_PRODUCTION_LOG.map((e) => e.level).sort();
    expect(levels).toEqual(["error", "warn"]);
  });
});

describe("logPrismaEngineEvent", () => {
  it("logs warn/error without message, query, or params", () => {
    const event = {
      message: MESSAGE,
      query: QUERY,
      params: PARAMS,
      target: "quaint",
    };
    const errorSpy = vi.spyOn(logger, "error");
    const warnSpy = vi.spyOn(logger, "warn");

    logPrismaEngineEvent("error", event);
    logPrismaEngineEvent("warn", event);

    const dumped =
      JSON.stringify(errorSpy.mock.calls) + JSON.stringify(warnSpy.mock.calls);
    expect(dumped).toContain(PRISMA_OR_DB_LOG_CLASS);
    expect(dumped).toContain("PrismaEngineLog");
    expect(dumped).not.toContain("quaint");
    expect(dumped).not.toContain("target");
    assertNoSqlLeak(dumped);
    errorSpy.mockRestore();
    warnSpy.mockRestore();
  });
});

describe("attachPrismaEngineLog", () => {
  it("subscribes only to warn and error and redacts event payloads", () => {
    const handlers: Record<string, (event: unknown) => void> = {};
    const client = {
      $on(eventType: "warn" | "error", callback: (event: unknown) => void) {
        handlers[eventType] = callback;
      },
    };
    const errorSpy = vi.spyOn(logger, "error");
    attachPrismaEngineLog(client);
    expect(Object.keys(handlers).sort()).toEqual(["error", "warn"]);
    expect(handlers).not.toHaveProperty("query");

    handlers.error({
      message: MESSAGE,
      query: QUERY,
      params: PARAMS,
    });
    const dumped = JSON.stringify(errorSpy.mock.calls);
    expect(dumped).toContain("PrismaEngineLog");
    assertNoSqlLeak(dumped);
    errorSpy.mockRestore();
  });
});
