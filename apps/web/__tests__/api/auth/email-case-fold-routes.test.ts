import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as forgotPassword } from "@/app/api/auth/forgot-password/route";
import { POST as resendVerification } from "@/app/api/auth/resend-verification/route";
import { ENUMERATION_SAFE_MESSAGE } from "@/lib/auth/account-tokens";
import { resetAccountLifecycleForTests } from "@/lib/auth/account-lifecycle";
import { prisma } from "@/lib/db";
import {
  getMailSender,
  NoOpMailSender,
  resetNoOpMailSenderForTests,
} from "@/lib/auth/mail-sender";
import { expectCaseFoldedEmailSql } from "../../lib/auth/query-raw-sql";

vi.mock("@/lib/db", () => ({
  prisma: {
    $queryRaw: vi.fn(),
    user: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    accountLifecycleToken: {
      create: vi.fn(),
      updateMany: vi.fn(),
    },
  },
}));

vi.mock("@/lib/logger", () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
  logWarn: vi.fn(),
  logError: vi.fn(),
  logInfo: vi.fn(),
  logDebug: vi.fn(),
}));

function jsonRequest(url: string, body: unknown): Request {
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const dupes = [
  {
    id: "a",
    email: "Pat@example.com",
    password: "hash",
    name: null,
    image: null,
    role: "USER",
    emailVerified: null,
  },
  {
    id: "b",
    email: "pat@example.com",
    password: "hash",
    name: null,
    image: null,
    role: "USER",
    emailVerified: null,
  },
];

describe("auth routes fail closed on case-duplicate emails", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetNoOpMailSenderForTests();
    resetAccountLifecycleForTests();
    vi.mocked(prisma.$queryRaw).mockResolvedValue(dupes as never);
  });

  it("forgot-password takes the unknown-email path", async () => {
    const duplicate = await forgotPassword(
      jsonRequest("http://localhost/api/auth/forgot-password", {
        email: "pat@example.com",
      }),
    );
    expectCaseFoldedEmailSql(vi.mocked(prisma.$queryRaw).mock.calls[0] ?? []);
    vi.mocked(prisma.$queryRaw).mockResolvedValue([] as never);
    const unknown = await forgotPassword(
      jsonRequest("http://localhost/api/auth/forgot-password", {
        email: "missing@example.com",
      }),
    );
    const mailer = getMailSender() as NoOpMailSender;
    const duplicateBody = await duplicate.json();
    const unknownBody = await unknown.json();

    expect(duplicate.status).toBe(200);
    expect(unknown.status).toBe(200);
    expect(duplicateBody).toEqual(unknownBody);
    expect(duplicateBody).toEqual({
      message: ENUMERATION_SAFE_MESSAGE.passwordResetRequest,
    });
    expect(prisma.accountLifecycleToken.create).not.toHaveBeenCalled();
    expect(mailer.delivered).toHaveLength(0);
  });

  it("resend-verification takes the unknown-email path", async () => {
    const duplicate = await resendVerification(
      jsonRequest("http://localhost/api/auth/resend-verification", {
        email: "pat@example.com",
      }),
    );
    expectCaseFoldedEmailSql(vi.mocked(prisma.$queryRaw).mock.calls[0] ?? []);
    vi.mocked(prisma.$queryRaw).mockResolvedValue([] as never);
    const unknown = await resendVerification(
      jsonRequest("http://localhost/api/auth/resend-verification", {
        email: "missing@example.com",
      }),
    );
    const mailer = getMailSender() as NoOpMailSender;
    const duplicateBody = await duplicate.json();
    const unknownBody = await unknown.json();

    expect(duplicate.status).toBe(200);
    expect(unknown.status).toBe(200);
    expect(duplicateBody).toEqual(unknownBody);
    expect(duplicateBody).toEqual({
      message: ENUMERATION_SAFE_MESSAGE.emailVerificationRequest,
    });
    expect(prisma.accountLifecycleToken.create).not.toHaveBeenCalled();
    expect(mailer.delivered).toHaveLength(0);
  });
});
