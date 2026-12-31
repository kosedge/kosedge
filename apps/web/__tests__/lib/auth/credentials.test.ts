import { beforeEach, describe, expect, it, vi } from "vitest";
import { compare } from "bcryptjs";
import { authorizeCredentials } from "@/lib/auth/credentials";
import { prisma } from "@/lib/db";
import { BCRYPT_COST, DUMMY_PASSWORD_HASH } from "@/lib/auth/password";
import { expectCaseFoldedEmailSql } from "./query-raw-sql";

vi.mock("@/lib/db", () => ({
  prisma: {
    $queryRaw: vi.fn(),
  },
}));
vi.mock("bcryptjs", () => ({
  compare: vi.fn(),
  hash: vi.fn(),
}));
vi.mock("@/lib/logger", () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
  logWarn: vi.fn(),
  logError: vi.fn(),
  logInfo: vi.fn(),
  logDebug: vi.fn(),
}));

const storedHash = "$2a$12$storedhashstoredhashstoredhashstoredhashstoredha";

function userRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "user-1",
    email: "known@example.com",
    name: "Known",
    image: null,
    role: "USER",
    password: storedHash,
    emailVerified: null,
    ...overrides,
  };
}

describe("authorizeCredentials", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(compare).mockResolvedValue(false as never);
  });

  it("compares against the dummy hash for an unknown email and returns null", async () => {
    vi.mocked(prisma.$queryRaw).mockResolvedValue([] as never);

    const result = await authorizeCredentials({
      email: "missing@example.com",
      password: "password123",
    });

    expect(result).toBeNull();
    expect(compare).toHaveBeenCalledTimes(1);
    expect(compare).toHaveBeenCalledWith("password123", DUMMY_PASSWORD_HASH);
    expect(
      DUMMY_PASSWORD_HASH.startsWith(
        `$2a$${String(BCRYPT_COST).padStart(2, "0")}$`,
      ),
    ).toBe(true);
    expectCaseFoldedEmailSql(vi.mocked(prisma.$queryRaw).mock.calls[0] ?? []);
  });

  it("compares the stored hash for a known email and returns null on mismatch", async () => {
    vi.mocked(prisma.$queryRaw).mockResolvedValue([userRow()] as never);

    const result = await authorizeCredentials({
      email: "known@example.com",
      password: "password123",
    });

    expect(result).toBeNull();
    expect(compare).toHaveBeenCalledTimes(1);
    expect(compare).toHaveBeenCalledWith("password123", storedHash);
  });

  it("looks up mixed-case emails with lower(email) equality", async () => {
    vi.mocked(compare).mockResolvedValue(true as never);
    vi.mocked(prisma.$queryRaw).mockResolvedValue([
      userRow({
        email: "Legacy.User@Example.com",
        name: null,
      }),
    ] as never);

    const result = await authorizeCredentials({
      email: "legacy.user@example.com",
      password: "password123",
    });

    expect(result).toEqual({
      id: "user-1",
      email: "Legacy.User@Example.com",
      name: null,
      image: null,
      role: "USER",
    });
    expectCaseFoldedEmailSql(vi.mocked(prisma.$queryRaw).mock.calls[0] ?? []);
  });

  it("returns the user when the stored hash matches", async () => {
    vi.mocked(compare).mockResolvedValue(true as never);
    vi.mocked(prisma.$queryRaw).mockResolvedValue([userRow()] as never);

    const result = await authorizeCredentials({
      email: "known@example.com",
      password: "password123",
    });

    expect(result).toEqual({
      id: "user-1",
      email: "known@example.com",
      name: "Known",
      image: null,
      role: "USER",
    });
    expect(compare).toHaveBeenCalledWith("password123", storedHash);
  });

  it("returns identical null for unknown vs known-wrong password and compares both", async () => {
    vi.mocked(prisma.$queryRaw)
      .mockResolvedValueOnce([] as never)
      .mockResolvedValueOnce([userRow({ name: null })] as never);

    const unknown = await authorizeCredentials({
      email: "missing@example.com",
      password: "password123",
    });
    const knownWrong = await authorizeCredentials({
      email: "known@example.com",
      password: "password123",
    });

    expect(unknown).toBeNull();
    expect(knownWrong).toBeNull();
    expect(unknown).toEqual(knownWrong);
    expect(compare).toHaveBeenCalledTimes(2);
    expect(compare).toHaveBeenNthCalledWith(
      1,
      "password123",
      DUMMY_PASSWORD_HASH,
    );
    expect(compare).toHaveBeenNthCalledWith(2, "password123", storedHash);
  });

  it("uses the dummy hash when the user has no password", async () => {
    vi.mocked(prisma.$queryRaw).mockResolvedValue([
      userRow({
        id: "oauth-1",
        email: "oauth@example.com",
        name: null,
        password: null,
      }),
    ] as never);

    const result = await authorizeCredentials({
      email: "oauth@example.com",
      password: "password123",
    });

    expect(result).toBeNull();
    expect(compare).toHaveBeenCalledWith("password123", DUMMY_PASSWORD_HASH);
  });

  it("fails closed on case-duplicate accounts with the dummy-hash timing path", async () => {
    vi.mocked(prisma.$queryRaw).mockResolvedValue([
      userRow({ id: "a", email: "Pat@example.com" }),
      userRow({ id: "b", email: "pat@example.com" }),
    ] as never);

    const result = await authorizeCredentials({
      email: "pat@example.com",
      password: "password123",
    });

    expect(result).toBeNull();
    expect(compare).toHaveBeenCalledTimes(1);
    expect(compare).toHaveBeenCalledWith("password123", DUMMY_PASSWORD_HASH);
    expectCaseFoldedEmailSql(vi.mocked(prisma.$queryRaw).mock.calls[0] ?? []);
  });

  it("does not treat a database outage as invalid credentials", async () => {
    vi.mocked(prisma.$queryRaw).mockRejectedValue(
      new Error("Can't reach database server at localhost:5432"),
    );

    await expect(
      authorizeCredentials({
        email: "known@example.com",
        password: "password123",
      }),
    ).rejects.toThrow(/can't reach database server/i);
    expect(compare).not.toHaveBeenCalled();
  });
});
