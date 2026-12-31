import { beforeEach, describe, expect, it, vi } from "vitest";
import { compare } from "bcryptjs";
import { authorizeCredentials } from "@/lib/auth/credentials";
import { prisma } from "@/lib/db";
import { BCRYPT_COST, DUMMY_PASSWORD_HASH } from "@/lib/auth/password";

vi.mock("@/lib/db", () => ({
  prisma: {
    user: {
      findFirst: vi.fn(),
    },
  },
}));
vi.mock("bcryptjs", () => ({
  compare: vi.fn(),
  hash: vi.fn(),
}));

const storedHash = "$2a$12$storedhashstoredhashstoredhashstoredhashstoredha";

describe("authorizeCredentials", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(compare).mockResolvedValue(false as never);
  });

  it("compares against the dummy hash for an unknown email and returns null", async () => {
    vi.mocked(prisma.user.findFirst).mockResolvedValue(null);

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
  });

  it("compares the stored hash for a known email and returns null on mismatch", async () => {
    vi.mocked(prisma.user.findFirst).mockResolvedValue({
      id: "user-1",
      email: "known@example.com",
      name: "Known",
      image: null,
      role: "USER",
      password: storedHash,
    } as any);

    const result = await authorizeCredentials({
      email: "known@example.com",
      password: "password123",
    });

    expect(result).toBeNull();
    expect(compare).toHaveBeenCalledTimes(1);
    expect(compare).toHaveBeenCalledWith("password123", storedHash);
  });

  it("looks up mixed-case emails insensitively", async () => {
    vi.mocked(compare).mockResolvedValue(true as never);
    vi.mocked(prisma.user.findFirst).mockResolvedValue({
      id: "user-1",
      email: "Legacy.User@Example.com",
      name: null,
      image: null,
      role: "USER",
      password: storedHash,
    } as any);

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
    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: {
        email: { equals: "legacy.user@example.com", mode: "insensitive" },
      },
    });
  });

  it("returns the user when the stored hash matches", async () => {
    vi.mocked(compare).mockResolvedValue(true as never);
    vi.mocked(prisma.user.findFirst).mockResolvedValue({
      id: "user-1",
      email: "known@example.com",
      name: "Known",
      image: null,
      role: "USER",
      password: storedHash,
    } as any);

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
    vi.mocked(prisma.user.findFirst)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: "user-1",
        email: "known@example.com",
        name: null,
        image: null,
        role: "USER",
        password: storedHash,
      } as any);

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
    vi.mocked(prisma.user.findFirst).mockResolvedValue({
      id: "oauth-1",
      email: "oauth@example.com",
      name: null,
      image: null,
      role: "USER",
      password: null,
    } as any);

    const result = await authorizeCredentials({
      email: "oauth@example.com",
      password: "password123",
    });

    expect(result).toBeNull();
    expect(compare).toHaveBeenCalledWith("password123", DUMMY_PASSWORD_HASH);
  });
});
