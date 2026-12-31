import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("account database dependency (names only)", () => {
  it("binds Prisma to DATABASE_URL and fails closed when the name is unset", () => {
    const src = readFileSync(path.join(process.cwd(), "lib/db.ts"), "utf8");
    expect(src).toContain("process.env.DATABASE_URL");
    expect(src).toContain(
      "DATABASE_URL is required at runtime for Prisma operations.",
    );
    expect(src).toContain("createMissingDatabaseProxy");
    expect(src).toContain("PRISMA_PRODUCTION_LOG");
    expect(src).toContain("attachPrismaEngineLog");
    expect(src).toContain('log: ["query", "error", "warn"]');
    expect(src).not.toMatch(/NODE_ENV === "production"[\s\S]{0,200}\["query"/);
  });
});
