import { describe, expect, it } from "vitest";
import {
  ACCOUNT_TOKEN_PURPOSE,
  ENUMERATION_SAFE_MESSAGE,
  accountTokenConsumeBlockReason,
  accountTokenHashesEqual,
  generateRawAccountToken,
  hashAccountToken,
  normalizeAccountEmail,
  type StoredAccountToken,
} from "@/lib/auth/account-tokens";

function token(
  overrides: Partial<StoredAccountToken> = {},
): StoredAccountToken {
  const now = new Date("2026-12-31T18:00:00.000Z");
  return {
    id: "tok-1",
    purpose: ACCOUNT_TOKEN_PURPOSE.PASSWORD_RESET,
    email: "user@example.com",
    userId: "user-1",
    tokenHash: hashAccountToken("raw-token"),
    expiresAt: new Date(now.getTime() + 60_000),
    usedAt: null,
    createdAt: now,
    ...overrides,
  };
}

describe("account tokens", () => {
  it("normalizes email to lowercase trimmed", () => {
    expect(normalizeAccountEmail("  A.B@Example.COM ")).toBe("a.b@example.com");
  });

  it("hashes tokens and compares hashes in constant-time helper", () => {
    const raw = generateRawAccountToken();
    const hash = hashAccountToken(raw);
    expect(hash).toHaveLength(64);
    expect(accountTokenHashesEqual(hash, hashAccountToken(raw))).toBe(true);
    expect(accountTokenHashesEqual(hash, hashAccountToken("other"))).toBe(
      false,
    );
  });

  it("blocks expired tokens", () => {
    const now = new Date("2026-12-31T18:00:00.000Z");
    const stored = token({
      expiresAt: new Date("2026-12-31T17:59:59.000Z"),
    });
    expect(
      accountTokenConsumeBlockReason(
        stored,
        now,
        ACCOUNT_TOKEN_PURPOSE.PASSWORD_RESET,
      ),
    ).toBe("invalid");
  });

  it("blocks reused tokens", () => {
    const now = new Date("2026-12-31T18:00:00.000Z");
    const stored = token({ usedAt: now });
    expect(
      accountTokenConsumeBlockReason(
        stored,
        now,
        ACCOUNT_TOKEN_PURPOSE.PASSWORD_RESET,
      ),
    ).toBe("invalid");
  });

  it("blocks missing tokens and purpose mismatch with the same reason", () => {
    const now = new Date("2026-12-31T18:00:00.000Z");
    expect(
      accountTokenConsumeBlockReason(
        null,
        now,
        ACCOUNT_TOKEN_PURPOSE.PASSWORD_RESET,
      ),
    ).toBe("invalid");
    expect(
      accountTokenConsumeBlockReason(
        token({ purpose: ACCOUNT_TOKEN_PURPOSE.EMAIL_VERIFICATION }),
        now,
        ACCOUNT_TOKEN_PURPOSE.PASSWORD_RESET,
      ),
    ).toBe("invalid");
  });

  it("accepts a fresh unused token", () => {
    const now = new Date("2026-12-31T18:00:00.000Z");
    expect(
      accountTokenConsumeBlockReason(
        token(),
        now,
        ACCOUNT_TOKEN_PURPOSE.PASSWORD_RESET,
      ),
    ).toBeNull();
  });

  it("uses one generic invalid-token copy", () => {
    expect(ENUMERATION_SAFE_MESSAGE.tokenInvalid).toBe(
      "This link is invalid or has expired.",
    );
  });
});
