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
  });
});
