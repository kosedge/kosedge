import { describe, expect, it } from "vitest";
import { createAccountLifecycle } from "@/lib/auth/account-lifecycle";
import {
  MemoryAccountLifecycleStore,
  createMemoryIssueRateLimiter,
} from "@/lib/auth/account-lifecycle-store";
import { NoOpMailSender } from "@/lib/auth/mail-sender";
import {
  ENUMERATION_SAFE_MESSAGE,
  ISSUE_RATE_LIMIT_PER_EMAIL,
  PASSWORD_RESET_TTL_MS,
} from "@/lib/auth/account-tokens";

function rawTokenFromMail(mailer: NoOpMailSender): string {
  const match = mailer.delivered.at(-1)?.text.match(/token=([A-Za-z0-9_-]+)/);
  if (!match?.[1]) throw new Error("expected token in noop mail text");
  return match[1];
}

describe("account lifecycle", () => {
  it("returns the same password-reset message for known and unknown emails", async () => {
    const store = new MemoryAccountLifecycleStore();
    const mailer = new NoOpMailSender();
    const lifecycle = createAccountLifecycle({
      store,
      mailer,
      rateLimiter: createMemoryIssueRateLimiter(),
      publicOrigin: "https://www.kosedge.com",
    });
    store.seedUser({
      id: "user-1",
      email: "known@example.com",
      emailVerified: null,
    });

    const known = await lifecycle.requestPasswordReset({
      email: "known@example.com",
      ip: "1.1.1.1",
    });
    const unknown = await lifecycle.requestPasswordReset({
      email: "missing@example.com",
      ip: "1.1.1.1",
    });

    expect(known).toEqual(unknown);
    expect(known.status).toBe(200);
    expect(known.message).toBe(ENUMERATION_SAFE_MESSAGE.passwordResetRequest);
    expect(mailer.delivered).toHaveLength(1);
    expect(mailer.delivered[0]?.to).toBe("known@example.com");
  });

  it("returns the same email-verification message for known and unknown emails", async () => {
    const store = new MemoryAccountLifecycleStore();
    const lifecycle = createAccountLifecycle({
      store,
      mailer: new NoOpMailSender(),
      rateLimiter: createMemoryIssueRateLimiter(),
    });
    store.seedUser({
      id: "user-1",
      email: "known@example.com",
      emailVerified: null,
    });

    const known = await lifecycle.requestEmailVerification({
      email: "known@example.com",
      ip: "2.2.2.2",
    });
    const unknown = await lifecycle.requestEmailVerification({
      email: "nobody@example.com",
      ip: "2.2.2.2",
    });
    expect(known).toEqual(unknown);
    expect(known.message).toBe(
      ENUMERATION_SAFE_MESSAGE.emailVerificationRequest,
    );
  });

  it("rejects an expired password-reset token with the generic invalid message", async () => {
    const store = new MemoryAccountLifecycleStore();
    const mailer = new NoOpMailSender();
    const issuedAt = new Date("2026-12-31T18:00:00.000Z");
    const issuer = createAccountLifecycle({
      store,
      mailer,
      rateLimiter: createMemoryIssueRateLimiter(),
      now: () => issuedAt,
    });
    store.seedUser({
      id: "user-1",
      email: "known@example.com",
      emailVerified: null,
    });
    await issuer.requestPasswordReset({
      email: "known@example.com",
      ip: "3.3.3.3",
    });
    const raw = rawTokenFromMail(mailer);

    const consumer = createAccountLifecycle({
      store,
      mailer: new NoOpMailSender(),
      rateLimiter: createMemoryIssueRateLimiter(),
      now: () => new Date(issuedAt.getTime() + PASSWORD_RESET_TTL_MS + 1),
    });
    const result = await consumer.consumePasswordReset({
      token: raw,
      password: "newpassword1",
    });
    expect(result).toEqual({
      status: 400,
      message: ENUMERATION_SAFE_MESSAGE.tokenInvalid,
    });
  });

  it("rejects reuse of a consumed password-reset token", async () => {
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
    await lifecycle.requestPasswordReset({
      email: "known@example.com",
      ip: "4.4.4.4",
    });
    const raw = rawTokenFromMail(mailer);

    const first = await lifecycle.consumePasswordReset({
      token: raw,
      password: "newpassword1",
    });
    const second = await lifecycle.consumePasswordReset({
      token: raw,
      password: "anotherpassword1",
    });

    expect(first).toEqual({
      status: 200,
      message: ENUMERATION_SAFE_MESSAGE.passwordResetSuccess,
    });
    expect(second).toEqual({
      status: 400,
      message: ENUMERATION_SAFE_MESSAGE.tokenInvalid,
    });
    expect(store.users.get("known@example.com")?.password).toBeTruthy();
  });

  it("rejects reuse of a consumed email-verification token", async () => {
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
    await lifecycle.requestEmailVerification({
      email: "known@example.com",
      ip: "5.5.5.5",
    });
    const raw = rawTokenFromMail(mailer);

    const first = await lifecycle.consumeEmailVerification({ token: raw });
    const second = await lifecycle.consumeEmailVerification({ token: raw });
    expect(first).toEqual({
      status: 200,
      message: ENUMERATION_SAFE_MESSAGE.emailVerified,
    });
    expect(second).toEqual({
      status: 400,
      message: ENUMERATION_SAFE_MESSAGE.tokenInvalid,
    });
    expect(store.users.get("known@example.com")?.emailVerified).toBeInstanceOf(
      Date,
    );
  });

  it("rate-limits issuance the same way for known and unknown emails", async () => {
    const store = new MemoryAccountLifecycleStore();
    const lifecycle = createAccountLifecycle({
      store,
      mailer: new NoOpMailSender(),
      rateLimiter: createMemoryIssueRateLimiter(),
    });
    store.seedUser({
      id: "user-1",
      email: "known@example.com",
      emailVerified: null,
    });

    const knownResults = [];
    const unknownResults = [];
    for (let i = 0; i < ISSUE_RATE_LIMIT_PER_EMAIL + 1; i += 1) {
      knownResults.push(
        await lifecycle.requestPasswordReset({
          email: "known@example.com",
          ip: `10.0.0.${i}`,
        }),
      );
      unknownResults.push(
        await lifecycle.requestPasswordReset({
          email: "ghost@example.com",
          ip: `10.1.0.${i}`,
        }),
      );
    }

    expect(knownResults.map((r) => r.status)).toEqual(
      unknownResults.map((r) => r.status),
    );
    expect(knownResults.at(-1)).toEqual({
      status: 429,
      message: ENUMERATION_SAFE_MESSAGE.tooManyRequests,
    });
    expect(unknownResults.at(-1)).toEqual(knownResults.at(-1));
  });

  it("records export/delete requests without fulfilling them", async () => {
    const store = new MemoryAccountLifecycleStore();
    const lifecycle = createAccountLifecycle({
      store,
      mailer: new NoOpMailSender(),
      rateLimiter: createMemoryIssueRateLimiter(),
    });
    const created = await lifecycle.createDataRequest({
      userId: "user-1",
      type: "DELETE",
    });
    expect(created.status).toBe("RECEIVED");
    const listed = await lifecycle.listDataRequests("user-1");
    expect(listed).toHaveLength(1);
    expect(listed[0]?.type).toBe("DELETE");
  });
});
