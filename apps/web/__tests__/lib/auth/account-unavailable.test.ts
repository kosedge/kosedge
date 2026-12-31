import { describe, expect, it, vi } from "vitest";
import { handleApiError } from "@/lib/api/error-handler";
import { logger } from "@/lib/logger";
import {
  ACCOUNT_UNAVAILABLE_CODE,
  ACCOUNT_UNAVAILABLE_COPY,
  accountActionErrorMessage,
  isAccountDatabaseUnavailable,
} from "@/lib/auth/account-unavailable";

describe("account database fail-closed", () => {
  it("recognizes missing DATABASE_URL and Prisma transport codes", () => {
    expect(
      isAccountDatabaseUnavailable(
        new Error("DATABASE_URL is required at runtime for Prisma operations."),
      ),
    ).toBe(true);
    expect(
      isAccountDatabaseUnavailable({
        code: "P1001",
        message: "Can't reach database server",
      }),
    ).toBe(true);
    expect(isAccountDatabaseUnavailable(new Error("Database error"))).toBe(
      false,
    );
    expect(isAccountDatabaseUnavailable(new Error("write failed"))).toBe(false);
  });

  it("maps unavailable DB errors to 503 without internals", async () => {
    const spy = vi.spyOn(logger, "error");
    const res = handleApiError(
      new Error("DATABASE_URL is required at runtime for Prisma operations."),
    );
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.error).toBe(ACCOUNT_UNAVAILABLE_COPY);
    expect(body.code).toBe(ACCOUNT_UNAVAILABLE_CODE);
    expect(JSON.stringify(body)).not.toMatch(/DATABASE_URL|P1001|postgres/i);
    const dumped = JSON.stringify(spy.mock.calls);
    expect(dumped).toContain(ACCOUNT_UNAVAILABLE_CODE);
    expect(dumped).not.toMatch(/DATABASE_URL|postgres|@example/i);
    spy.mockRestore();
  });

  it("does not rewrite generic 500s", async () => {
    const res = handleApiError(new Error("write failed"));
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.code).toBe("INTERNAL_ERROR");
    expect(body.error).toBe("An internal error occurred");
  });

  it("maps HTTP 5xx on the client without echoing server bodies", () => {
    expect(accountActionErrorMessage(503, "fallback")).toBe(
      ACCOUNT_UNAVAILABLE_COPY,
    );
    expect(accountActionErrorMessage(400, "Invalid input")).toBe(
      "Invalid input",
    );
  });
});
