import { beforeEach, describe, expect, it } from "vitest";
import { POST as forgotPassword } from "@/app/api/auth/forgot-password/route";
import { POST as resetPassword } from "@/app/api/auth/reset-password/route";
import { POST as resendVerification } from "@/app/api/auth/resend-verification/route";
import { POST as verifyEmail } from "@/app/api/auth/verify-email/route";
import {
  createAccountLifecycle,
  setAccountLifecycleForTests,
} from "@/lib/auth/account-lifecycle";
import {
  MemoryAccountLifecycleStore,
  createMemoryIssueRateLimiter,
} from "@/lib/auth/account-lifecycle-store";
import { NoOpMailSender } from "@/lib/auth/mail-sender";
import { ENUMERATION_SAFE_MESSAGE } from "@/lib/auth/account-tokens";

function jsonRequest(url: string, body: unknown): Request {
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function installLifecycle() {
  const store = new MemoryAccountLifecycleStore();
  const mailer = new NoOpMailSender();
  const lifecycle = createAccountLifecycle({
    store,
    mailer,
    rateLimiter: createMemoryIssueRateLimiter(),
  });
  store.seedUser({
    id: "user-1",
    email: "known@example.com",
    emailVerified: null,
  });
  setAccountLifecycleForTests(lifecycle);
  return { store, mailer };
}

describe("account lifecycle HTTP routes", () => {
  beforeEach(() => {
    installLifecycle();
  });

  it("forgot-password is enumeration-safe", async () => {
    const known = await forgotPassword(
      jsonRequest("http://localhost/api/auth/forgot-password", {
        email: "known@example.com",
      }),
    );
    const unknown = await forgotPassword(
      jsonRequest("http://localhost/api/auth/forgot-password", {
        email: "missing@example.com",
      }),
    );
    const knownBody = await known.json();
    const unknownBody = await unknown.json();
    expect(known.status).toBe(200);
    expect(unknown.status).toBe(200);
    expect(known.status).toBe(unknown.status);
    expect(knownBody).toEqual(unknownBody);
    expect(JSON.stringify(knownBody)).toBe(JSON.stringify(unknownBody));
    expect(knownBody.message).toBe(
      ENUMERATION_SAFE_MESSAGE.passwordResetRequest,
    );
  });

  it("resend-verification is enumeration-safe", async () => {
    const known = await resendVerification(
      jsonRequest("http://localhost/api/auth/resend-verification", {
        email: "known@example.com",
      }),
    );
    const unknown = await resendVerification(
      jsonRequest("http://localhost/api/auth/resend-verification", {
        email: "missing@example.com",
      }),
    );
    const knownBody = await known.json();
    const unknownBody = await unknown.json();
    expect(known.status).toBe(unknown.status);
    expect(known.status).toBe(200);
    expect(knownBody).toEqual(unknownBody);
    expect(JSON.stringify(knownBody)).toBe(JSON.stringify(unknownBody));
  });

  it("reset-password reuse returns the generic invalid message", async () => {
    const { mailer } = installLifecycle();
    await forgotPassword(
      jsonRequest("http://localhost/api/auth/forgot-password", {
        email: "known@example.com",
      }),
    );
    const match = mailer.delivered[0]?.text.match(/token=([A-Za-z0-9_-]+)/);
    const token = match?.[1];
    expect(token).toBeTruthy();

    const first = await resetPassword(
      jsonRequest("http://localhost/api/auth/reset-password", {
        token,
        password: "newpassword1",
      }),
    );
    const second = await resetPassword(
      jsonRequest("http://localhost/api/auth/reset-password", {
        token,
        password: "newpassword2",
      }),
    );
    expect(first.status).toBe(200);
    expect(second.status).toBe(400);
    expect(await second.json()).toEqual({
      message: ENUMERATION_SAFE_MESSAGE.tokenInvalid,
    });
  });

  it("verify-email rejects a missing token without revealing accounts", async () => {
    const res = await verifyEmail(
      jsonRequest("http://localhost/api/auth/verify-email", { token: "nope" }),
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      message: ENUMERATION_SAFE_MESSAGE.tokenInvalid,
    });
  });
});
