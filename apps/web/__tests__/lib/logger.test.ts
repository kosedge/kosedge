import { describe, expect, it, vi } from "vitest";
import { Prisma } from "#prisma";
import { handleApiError } from "@/lib/api/error-handler";
import {
  ACCOUNT_UNAVAILABLE_CODE,
  logAccountDatabaseOutage,
} from "@/lib/auth/account-unavailable";
import {
  PRISMA_OR_DB_LOG_CLASS,
  errorFieldsForLog,
  logError,
  logger,
} from "@/lib/logger";

const EMAIL = "pat@example.com";
const QUERY_ARG = "where:{email:'pat@example.com'}";
const LEAKY_MESSAGE = `Invalid prisma.user.findUnique() invocation for ${EMAIL} ${QUERY_ARG}`;
const CLIENT_VERSION = "7.4.0";

function leakyStack(name: string): string {
  return `${name}: ${LEAKY_MESSAGE}\n    at query (${QUERY_ARG})`;
}

function assertNoLeak(dumped: string) {
  expect(dumped).not.toContain(EMAIL);
  expect(dumped).not.toContain(QUERY_ARG);
  expect(dumped).not.toMatch(/pat@example\.com/i);
  expect(dumped).not.toContain("findUnique");
}

function prismaClientErrors(): Array<{ name: string; error: Error }> {
  const known = new Prisma.PrismaClientKnownRequestError(LEAKY_MESSAGE, {
    code: "P2002",
    clientVersion: CLIENT_VERSION,
    meta: { target: ["email"], query: QUERY_ARG },
  });
  known.stack = leakyStack("PrismaClientKnownRequestError");

  const unknown = new Prisma.PrismaClientUnknownRequestError(LEAKY_MESSAGE, {
    clientVersion: CLIENT_VERSION,
  });
  unknown.stack = leakyStack("PrismaClientUnknownRequestError");

  const panic = new Prisma.PrismaClientRustPanicError(
    LEAKY_MESSAGE,
    CLIENT_VERSION,
  );
  panic.stack = leakyStack("PrismaClientRustPanicError");

  const init = new Prisma.PrismaClientInitializationError(
    LEAKY_MESSAGE,
    CLIENT_VERSION,
  );
  init.stack = leakyStack("PrismaClientInitializationError");

  const validation = new Prisma.PrismaClientValidationError(LEAKY_MESSAGE, {
    clientVersion: CLIENT_VERSION,
  });
  validation.stack = leakyStack("PrismaClientValidationError");

  return [
    { name: "PrismaClientKnownRequestError", error: known },
    { name: "PrismaClientUnknownRequestError", error: unknown },
    { name: "PrismaClientRustPanicError", error: panic },
    { name: "PrismaClientInitializationError", error: init },
    { name: "PrismaClientValidationError", error: validation },
  ];
}

describe("errorFieldsForLog", () => {
  it("omits Prisma messages and stacks that may carry query args", () => {
    const err = Object.assign(
      new Error(
        "Can't reach database server at localhost:5432 for pat@example.com",
      ),
      { code: "P1001" },
    );
    const fields = errorFieldsForLog(err);
    expect(fields.class).toBe(PRISMA_OR_DB_LOG_CLASS);
    expect(fields.code).toBe("P1001");
    expect(fields).not.toHaveProperty("message");
    expect(fields).not.toHaveProperty("stack");
    expect(JSON.stringify(fields)).not.toMatch(
      /pat@example.com|Can't reach|DATABASE_URL/i,
    );
  });

  it("redacts emails from generic error messages and stacks", () => {
    const err = new Error("write failed for pat@example.com");
    err.stack = "Error: write failed for pat@example.com\n    at lookup";
    const fields = errorFieldsForLog(err);
    expect(fields.message).toBe("write failed for [redacted]");
    expect(String(fields.stack)).toContain("[redacted]");
    expect(JSON.stringify(fields)).not.toMatch(/pat@example.com/i);
  });
});

describe("Prisma client error log redaction", () => {
  it.each(prismaClientErrors())(
    "omits email and query args from logged output for $name",
    ({ name, error }) => {
      const spy = vi.spyOn(logger, "error");
      const fields = errorFieldsForLog(error);
      expect(fields.name).toBe(name);
      expect(fields.class).toBe(PRISMA_OR_DB_LOG_CLASS);
      expect(fields).not.toHaveProperty("message");
      expect(fields).not.toHaveProperty("stack");
      expect(fields).not.toHaveProperty("meta");
      if (name === "PrismaClientKnownRequestError") {
        expect(fields.code).toBe("P2002");
      } else {
        expect(fields).not.toHaveProperty("code");
      }
      assertNoLeak(JSON.stringify(fields));

      logError(error, { apiError: true });
      const dumped = JSON.stringify(spy.mock.calls);
      expect(dumped).toContain(name);
      expect(dumped).toContain(PRISMA_OR_DB_LOG_CLASS);
      assertNoLeak(dumped);
      spy.mockRestore();
    },
  );

  it("omits email and query args from logged output for DatabaseError driver errors", () => {
    class DatabaseError extends Error {
      severity = "ERROR";
      code = "23505";
      detail = `Key (email)=(${EMAIL}) already exists. ${QUERY_ARG}`;
      constructor() {
        super(LEAKY_MESSAGE);
        this.name = "DatabaseError";
        this.stack = leakyStack("DatabaseError");
      }
    }
    const error = new DatabaseError();
    const spy = vi.spyOn(logger, "error");
    const fields = errorFieldsForLog(error);
    expect(fields.name).toBe("DatabaseError");
    expect(fields.class).toBe(PRISMA_OR_DB_LOG_CLASS);
    expect(fields).not.toHaveProperty("message");
    expect(fields).not.toHaveProperty("stack");
    expect(fields).not.toHaveProperty("detail");
    expect(fields).not.toHaveProperty("code");
    assertNoLeak(JSON.stringify(fields));

    logError(error);
    const dumped = JSON.stringify(spy.mock.calls);
    expect(dumped).toContain("DatabaseError");
    assertNoLeak(dumped);
    spy.mockRestore();
  });

  it("handleApiError logs PrismaClientValidationError without email or query args", async () => {
    const spy = vi.spyOn(logger, "error");
    const error = new Prisma.PrismaClientValidationError(LEAKY_MESSAGE, {
      clientVersion: CLIENT_VERSION,
    });
    error.stack = leakyStack("PrismaClientValidationError");
    const res = handleApiError(error);
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.code).toBe("INTERNAL_ERROR");
    const dumped = JSON.stringify(spy.mock.calls);
    expect(dumped).toContain("PrismaClientValidationError");
    expect(dumped).toContain(PRISMA_OR_DB_LOG_CLASS);
    expect(dumped).not.toContain(ACCOUNT_UNAVAILABLE_CODE);
    assertNoLeak(dumped);
    spy.mockRestore();
  });

  it("keeps the ACCOUNT_UNAVAILABLE log event unchanged", () => {
    const spy = vi.spyOn(logger, "error");
    const err = Object.assign(new Error(LEAKY_MESSAGE), { code: "P1001" });
    logAccountDatabaseOutage("api", err);
    expect(spy).toHaveBeenCalledWith(
      {
        code: ACCOUNT_UNAVAILABLE_CODE,
        class: "AccountDatabaseUnavailable",
        surface: "api",
        prismaCode: "P1001",
      },
      ACCOUNT_UNAVAILABLE_CODE,
    );
    const dumped = JSON.stringify(spy.mock.calls);
    assertNoLeak(dumped);
    spy.mockRestore();
  });
});
