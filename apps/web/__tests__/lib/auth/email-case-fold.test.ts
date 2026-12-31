import { beforeEach, describe, expect, it, vi } from "vitest";
import { findUsersByEmailCaseFolded } from "@/lib/auth/email-case-fold";
import { prisma } from "@/lib/db";
import { logWarn } from "@/lib/logger";
import type { CaseFoldedUserRow } from "@/lib/auth/email-case-fold";
import { expectCaseFoldedEmailSql } from "./query-raw-sql";

vi.mock("@/lib/db", () => ({
  prisma: {
    $queryRaw: vi.fn(),
  },
}));

vi.mock("@/lib/logger", () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
  logWarn: vi.fn(),
  logError: vi.fn(),
  logInfo: vi.fn(),
  logDebug: vi.fn(),
}));

function row(email: string, id: string): CaseFoldedUserRow {
  return {
    id,
    email,
    password: "hash",
    name: null,
    image: null,
    role: "USER",
    emailVerified: null,
  };
}

function mockExactLowerMatch(table: CaseFoldedUserRow[]) {
  vi.mocked(prisma.$queryRaw).mockImplementation((...args: unknown[]) => {
    expectCaseFoldedEmailSql(args);
    const bound = String(args[1] ?? "");
    const needle = bound.toLowerCase();
    return Promise.resolve(
      table.filter((user) => user.email.toLowerCase() === needle),
    ) as never;
  });
}

describe("findUsersByEmailCaseFolded", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does not treat underscore as a wildcard (a_b vs axb)", async () => {
    mockExactLowerMatch([
      row("axb@example.com", "wildcard"),
      row("a_b@example.com", "literal"),
    ]);

    const matches = await findUsersByEmailCaseFolded("a_b@example.com");

    expect(matches.map((user) => user.id)).toEqual(["literal"]);
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    expectCaseFoldedEmailSql(vi.mocked(prisma.$queryRaw).mock.calls[0] ?? []);
  });

  it("does not treat percent as a wildcard", async () => {
    mockExactLowerMatch([
      row("axb@example.com", "wildcard"),
      row("a%b@example.com", "literal"),
    ]);

    const matches = await findUsersByEmailCaseFolded("a%b@example.com");

    expect(matches.map((user) => user.id)).toEqual(["literal"]);
    expectCaseFoldedEmailSql(vi.mocked(prisma.$queryRaw).mock.calls[0] ?? []);
  });

  it("matches mixed-case legacy rows by lower(email) equality", async () => {
    mockExactLowerMatch([row("Legacy.User@Example.com", "legacy")]);

    const matches = await findUsersByEmailCaseFolded("legacy.user@example.com");

    expect(matches).toHaveLength(1);
    expect(matches[0]?.id).toBe("legacy");
    expect(matches[0]?.email).toBe("Legacy.User@Example.com");
    expectCaseFoldedEmailSql(vi.mocked(prisma.$queryRaw).mock.calls[0] ?? []);
  });

  it("returns every case-duplicate row and logs a PII-free count", async () => {
    const dupes = [row("Pat@example.com", "a"), row("pat@example.com", "b")];
    mockExactLowerMatch(dupes);

    const matches = await findUsersByEmailCaseFolded("PAT@example.com");

    expect(matches).toHaveLength(2);
    expect(logWarn).toHaveBeenCalledWith("auth email case-fold ambiguous", {
      count: 2,
    });
    const serialized = JSON.stringify(vi.mocked(logWarn).mock.calls);
    expect(serialized).not.toMatch(/pat@example\.com/i);
    expect(serialized).not.toContain("id");
  });
});
