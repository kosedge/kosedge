import { describe, expect, it } from "vitest";
import { errorFieldsForLog } from "@/lib/logger";

describe("errorFieldsForLog", () => {
  it("omits Prisma messages and stacks that may carry query args", () => {
    const err = Object.assign(
      new Error(
        "Can't reach database server at localhost:5432 for pat@example.com",
      ),
      { code: "P1001" },
    );
    const fields = errorFieldsForLog(err);
    expect(fields.class).toBe("AccountDatabaseUnavailable");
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
