// apps/web/__tests__/api/auth/register.test.ts
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/auth/register/route";
import { requestEmailVerification } from "@/lib/auth/account-lifecycle";
import { prisma } from "@/lib/db";
import {
  flushAuthSideEffectsForTests,
  REGISTER_ACCEPTED_BODY,
  REGISTER_ACCEPTED_STATUS,
} from "@/lib/auth/enumeration";
import {
  EXISTING_ACCOUNT_NOTICE_TEXT,
  getMailSender,
  NoOpMailSender,
  resetNoOpMailSenderForTests,
} from "@/lib/auth/mail-sender";
import { BCRYPT_COST } from "@/lib/auth/password";
import { hash } from "bcryptjs";
import { expectCaseFoldedEmailSql } from "../../lib/auth/query-raw-sql";

vi.mock("@/lib/db", () => ({
  prisma: {
    $queryRaw: vi.fn(),
    user: {
      findFirst: vi.fn(),
      create: vi.fn(),
    },
  },
}));
vi.mock("bcryptjs", () => ({
  hash: vi.fn(),
}));
vi.mock("@/lib/auth/account-lifecycle", () => ({
  requestEmailVerification: vi.fn(),
}));
vi.mock("@/lib/logger", () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
  logWarn: vi.fn(),
  logError: vi.fn(),
  logInfo: vi.fn(),
  logDebug: vi.fn(),
}));

function registerRequest(body: unknown): Request {
  return new Request("http://localhost/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const validBody = {
  email: "test@example.com",
  password: "password123",
  name: "Test User",
};

function existingRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "existing-user",
    email: "test@example.com",
    password: "hashed",
    name: null,
    image: null,
    role: "USER",
    emailVerified: null,
    ...overrides,
  };
}

describe("POST /api/auth/register", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetNoOpMailSenderForTests();
    vi.mocked(hash).mockResolvedValue("hashed-password" as never);
    vi.mocked(requestEmailVerification).mockResolvedValue({
      status: 200,
      message:
        "If an account exists for that email, we sent a verification link.",
    });
  });

  it("should create a new user with valid input", async () => {
    vi.mocked(prisma.$queryRaw).mockResolvedValue([] as never);
    vi.mocked(prisma.user.create).mockResolvedValue({
      id: "user-1",
    } as never);

    const response = await POST(registerRequest(validBody));
    await flushAuthSideEffectsForTests();
    const data = await response.json();

    expect(response.status).toBe(REGISTER_ACCEPTED_STATUS);
    expect(data).toEqual(REGISTER_ACCEPTED_BODY);
    expect(data.user).toBeUndefined();
    expect(hash).toHaveBeenCalledWith("password123", BCRYPT_COST);
    expectCaseFoldedEmailSql(vi.mocked(prisma.$queryRaw).mock.calls[0] ?? []);
    expect(prisma.user.create).toHaveBeenCalled();
    expect(requestEmailVerification).toHaveBeenCalled();
  });

  it("should reject registration with invalid email", async () => {
    const response = await POST(
      registerRequest({
        email: "invalid-email",
        password: "password123",
      }),
    );
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toBe("Invalid input");
    expect(hash).not.toHaveBeenCalled();
  });

  it("should reject registration with short password", async () => {
    const response = await POST(
      registerRequest({
        email: "test@example.com",
        password: "short",
      }),
    );
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toBe("Invalid input");
    expect(hash).not.toHaveBeenCalled();
  });

  it("returns the accepted body when the email already exists", async () => {
    vi.mocked(prisma.$queryRaw).mockResolvedValue([existingRow()] as never);
    vi.mocked(prisma.user.findFirst).mockResolvedValue({
      id: "existing-user",
    } as never);

    const response = await POST(
      registerRequest({
        email: "test@example.com",
        password: "password123",
      }),
    );
    await flushAuthSideEffectsForTests();
    const data = await response.json();
    const mailer = getMailSender() as NoOpMailSender;

    expect(response.status).toBe(REGISTER_ACCEPTED_STATUS);
    expect(data).toEqual(REGISTER_ACCEPTED_BODY);
    expect(hash).toHaveBeenCalledWith("password123", BCRYPT_COST);
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(requestEmailVerification).not.toHaveBeenCalled();
    expect(mailer.delivered).toHaveLength(1);
    expect(mailer.delivered[0]?.to).toBe("test@example.com");
    expect(mailer.delivered[0]?.text).toBe(EXISTING_ACCOUNT_NOTICE_TEXT);
  });

  it("treats mixed-case existing emails as duplicates", async () => {
    vi.mocked(prisma.$queryRaw).mockResolvedValue([
      existingRow({ id: "legacy-user", email: "Test@Example.com" }),
    ] as never);
    vi.mocked(prisma.user.findFirst).mockResolvedValue({
      id: "legacy-user",
    } as never);

    const response = await POST(
      registerRequest({
        email: "Test@Example.com",
        password: "password123",
      }),
    );
    await flushAuthSideEffectsForTests();

    expect(response.status).toBe(REGISTER_ACCEPTED_STATUS);
    expect(await response.json()).toEqual(REGISTER_ACCEPTED_BODY);
    expectCaseFoldedEmailSql(vi.mocked(prisma.$queryRaw).mock.calls[0] ?? []);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it("returns identical status and body for new vs existing emails and hashes both", async () => {
    vi.mocked(prisma.$queryRaw)
      .mockResolvedValueOnce([] as never)
      .mockResolvedValueOnce([existingRow()] as never);
    vi.mocked(prisma.user.findFirst).mockResolvedValue({
      id: "existing-user",
    } as never);
    vi.mocked(prisma.user.create).mockResolvedValue({ id: "user-1" } as never);

    const created = await POST(registerRequest(validBody));
    const duplicate = await POST(registerRequest(validBody));
    await flushAuthSideEffectsForTests();
    const createdBody = await created.json();
    const duplicateBody = await duplicate.json();

    expect(created.status).toBe(duplicate.status);
    expect(created.status).toBe(REGISTER_ACCEPTED_STATUS);
    expect(createdBody).toEqual(duplicateBody);
    expect(createdBody).toEqual(REGISTER_ACCEPTED_BODY);
    expect(hash).toHaveBeenCalledTimes(2);
    expect(hash).toHaveBeenNthCalledWith(1, "password123", BCRYPT_COST);
    expect(hash).toHaveBeenNthCalledWith(2, "password123", BCRYPT_COST);
  });

  it("treats a unique-constraint race as accepted, not an error", async () => {
    vi.mocked(prisma.$queryRaw).mockResolvedValue([] as never);
    vi.mocked(prisma.user.create).mockRejectedValue({ code: "P2002" });

    const response = await POST(registerRequest(validBody));
    await flushAuthSideEffectsForTests();
    const data = await response.json();
    const mailer = getMailSender() as NoOpMailSender;

    expect(response.status).toBe(REGISTER_ACCEPTED_STATUS);
    expect(data).toEqual(REGISTER_ACCEPTED_BODY);
    expect(hash).toHaveBeenCalledWith("password123", BCRYPT_COST);
    expect(mailer.delivered[0]?.text).toBe(EXISTING_ACCOUNT_NOTICE_TEXT);
  });

  it("surfaces non-unique create failures as 500", async () => {
    vi.mocked(prisma.$queryRaw).mockResolvedValue([] as never);
    vi.mocked(prisma.user.create).mockRejectedValue(new Error("write failed"));

    const response = await POST(registerRequest(validBody));
    const data = await response.json();

    expect(response.status).toBe(500);
    expect(data.error).toBe("An internal error occurred");
    expect(data.code).toBe("INTERNAL_ERROR");
  });

  it("should handle database errors gracefully", async () => {
    vi.mocked(prisma.$queryRaw).mockRejectedValue(new Error("Database error"));

    const response = await POST(registerRequest(validBody));
    const data = await response.json();

    expect(response.status).toBe(500);
    expect(data.error).toBe("An internal error occurred");
    expect(data.code).toBe("INTERNAL_ERROR");
    expect(hash).toHaveBeenCalledWith("password123", BCRYPT_COST);
  });

  it("still accepts signup if verification issuance throws", async () => {
    vi.mocked(prisma.$queryRaw).mockResolvedValue([] as never);
    vi.mocked(prisma.user.create).mockResolvedValue({ id: "user-1" } as never);
    vi.mocked(requestEmailVerification).mockRejectedValue(
      new Error("mail unavailable"),
    );

    const response = await POST(registerRequest(validBody));
    await flushAuthSideEffectsForTests();
    expect(response.status).toBe(REGISTER_ACCEPTED_STATUS);
    expect(await response.json()).toEqual(REGISTER_ACCEPTED_BODY);
  });

  it("fails closed on case-duplicate emails with the same 202", async () => {
    vi.mocked(prisma.$queryRaw).mockResolvedValue([
      existingRow({ id: "a", email: "Pat@example.com" }),
      existingRow({ id: "b", email: "pat@example.com" }),
    ] as never);

    const response = await POST(
      registerRequest({
        email: "pat@example.com",
        password: "password123",
      }),
    );
    await flushAuthSideEffectsForTests();
    const data = await response.json();
    const mailer = getMailSender() as NoOpMailSender;

    expect(response.status).toBe(REGISTER_ACCEPTED_STATUS);
    expect(data).toEqual(REGISTER_ACCEPTED_BODY);
    expect(hash).toHaveBeenCalledWith("password123", BCRYPT_COST);
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(requestEmailVerification).not.toHaveBeenCalled();
    expect(mailer.delivered).toHaveLength(1);
    expectCaseFoldedEmailSql(vi.mocked(prisma.$queryRaw).mock.calls[0] ?? []);
  });
});
