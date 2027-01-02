import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AUTH_ENUMERATION_MIN_RESPONSE_MS,
  authEnumerationPadMs,
  enqueueAuthSideEffect,
  flushAuthSideEffectsForTests,
  isUniqueConstraintError,
  REGISTER_ACCEPTED_BODY,
  REGISTER_ACCEPTED_MESSAGE,
  REGISTER_ACCEPTED_STATUS,
  REGISTER_ENUMERATION_MIN_RESPONSE_MS,
  settleAuthEnumerationResponse,
} from "@/lib/auth/enumeration";
import { logger } from "@/lib/logger";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("auth enumeration helpers", () => {
  it("identifies Prisma unique-constraint errors", () => {
    expect(isUniqueConstraintError({ code: "P2002" })).toBe(true);
    expect(isUniqueConstraintError({ code: "P2003" })).toBe(false);
    expect(isUniqueConstraintError(new Error("nope"))).toBe(false);
    expect(isUniqueConstraintError(null)).toBe(false);
  });

  it("skips the response pad in tests", () => {
    expect(authEnumerationPadMs()).toBe(0);
    expect(authEnumerationPadMs(REGISTER_ENUMERATION_MIN_RESPONSE_MS)).toBe(0);
    expect(AUTH_ENUMERATION_MIN_RESPONSE_MS).toBeGreaterThan(0);
    expect(REGISTER_ENUMERATION_MIN_RESPONSE_MS).toBeGreaterThanOrEqual(1000);
  });

  it("returns the value immediately when the pad is zero", async () => {
    const started = Date.now();
    const result = await settleAuthEnumerationResponse(
      started,
      { ok: true },
      0,
    );
    expect(result).toEqual({ ok: true });
    expect(Date.now() - started).toBeLessThan(50);
  });

  it("exports the public register accepted contract", () => {
    expect(REGISTER_ACCEPTED_STATUS).toBe(202);
    expect(REGISTER_ACCEPTED_BODY).toEqual({
      ok: true,
      message: REGISTER_ACCEPTED_MESSAGE,
    });
    expect(REGISTER_ACCEPTED_MESSAGE).toBe(
      "Thanks. Continue to sign in with your email and password.",
    );
  });

  it("runs deferred side effects in the test fallback", async () => {
    let ran = false;
    enqueueAuthSideEffect(async () => {
      ran = true;
    });
    await flushAuthSideEffectsForTests();
    expect(ran).toBe(true);
  });

  it("applies the floor when NODE_ENV is production", async () => {
    vi.useFakeTimers();
    vi.stubEnv("NODE_ENV", "production");
    expect(process.env.VITEST).toBeTruthy();
    expect(authEnumerationPadMs(250)).toBe(250);

    const started = Date.now();
    const pending = settleAuthEnumerationResponse(started, { ok: true }, 250);
    let resolved: { ok: boolean } | undefined;
    void pending.then((value) => {
      resolved = value;
    });

    await vi.advanceTimersByTimeAsync(249);
    expect(resolved).toBeUndefined();

    await vi.advanceTimersByTimeAsync(1);
    await pending;
    expect(resolved).toEqual({ ok: true });
  });

  it("logs deferred side-effect failures without PII", async () => {
    const warn = vi
      .spyOn(logger, "warn")
      .mockImplementation(() => undefined as never);

    const err = Object.assign(new Error("mail failed for user@example.com"), {
      name: "MailError",
      code: "ECONNRESET",
    });
    enqueueAuthSideEffect(async () => {
      throw err;
    });
    await flushAuthSideEffectsForTests();

    expect(warn).toHaveBeenCalledWith(
      { name: "MailError", code: "ECONNRESET" },
      "auth side-effect failed",
    );
    const dumped = JSON.stringify(warn.mock.calls);
    expect(dumped).not.toContain("user@example.com");
    expect(dumped).not.toContain("mail failed");
  });
});
