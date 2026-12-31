import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";
import {
  ACCOUNT_UNAVAILABLE_CODE,
  ACCOUNT_UNAVAILABLE_COPY,
} from "@/lib/auth/account-unavailable";

const getHandler = vi.fn();
const postHandler = vi.fn();

vi.mock("@/lib/auth", () => ({
  handlers: {
    GET: (...args: unknown[]) => getHandler(...args),
    POST: (...args: unknown[]) => postHandler(...args),
  },
}));

vi.mock("@/lib/logger", () => ({
  logger: {
    error: vi.fn(),
    warn: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
  },
  logError: vi.fn(),
  logInfo: vi.fn(),
  logWarn: vi.fn(),
  logDebug: vi.fn(),
  errorFieldsForLog: vi.fn(),
}));

const { GET, POST } = await import("@/app/api/auth/[...nextauth]/route");
const { logError, logger } = await import("@/lib/logger");

function credentialsRequest(email: string): NextRequest {
  return new Request("http://localhost/api/auth/callback/credentials", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      email,
      password: "password123",
    }).toString(),
  }) as unknown as NextRequest;
}

describe("NextAuth catch wrapper", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns identical 503 ACCOUNT_UNAVAILABLE bodies for known and unknown emails on DB outage", async () => {
    postHandler.mockRejectedValue({
      code: "P1001",
      message: "Can't reach database server at localhost:5432",
    });

    const known = await POST(credentialsRequest("known@example.com"));
    const unknown = await POST(credentialsRequest("missing@example.com"));
    const knownBody = await known.json();
    const unknownBody = await unknown.json();

    expect(known.status).toBe(503);
    expect(unknown.status).toBe(503);
    expect(known.status).toBe(unknown.status);
    expect(knownBody).toEqual(unknownBody);
    expect(JSON.stringify(knownBody)).toBe(JSON.stringify(unknownBody));
    expect(knownBody).toEqual({
      error: ACCOUNT_UNAVAILABLE_COPY,
      code: ACCOUNT_UNAVAILABLE_CODE,
    });
    const dumped = JSON.stringify(knownBody) + JSON.stringify(unknownBody);
    expect(dumped).not.toMatch(
      /known@example.com|missing@example.com|P1001|Can't reach|AuthError/i,
    );
    expect(JSON.stringify(vi.mocked(logger.error).mock.calls)).not.toMatch(
      /known@example.com|missing@example.com|Can't reach/i,
    );
  });

  it("never returns e.message and is identical for known vs unknown emails on generic errors", async () => {
    postHandler.mockImplementation(async (req: Request) => {
      const text = await req.text();
      const email = new URLSearchParams(text).get("email") ?? "";
      throw new Error(`No user ${email}`);
    });

    const known = await POST(credentialsRequest("known@example.com"));
    const unknown = await POST(credentialsRequest("missing@example.com"));
    const knownBody = await known.json();
    const unknownBody = await unknown.json();

    expect(known.status).toBe(500);
    expect(unknown.status).toBe(500);
    expect(knownBody).toEqual(unknownBody);
    expect(JSON.stringify(knownBody)).toBe(JSON.stringify(unknownBody));
    expect(knownBody).toEqual({
      error: "An internal error occurred",
      code: "INTERNAL_ERROR",
    });
    expect(JSON.stringify(knownBody)).not.toMatch(
      /known@example.com|missing@example.com|No user|AuthError/i,
    );
    expect(logError).toHaveBeenCalled();
  });

  it("GET uses the same generic body and does not echo e.message", async () => {
    getHandler.mockRejectedValue(
      new Error("secret internals for pat@example.com"),
    );
    const res = await GET(
      new Request(
        "http://localhost/api/auth/session",
      ) as unknown as NextRequest,
    );
    const body = await res.json();
    expect(res.status).toBe(500);
    expect(body).toEqual({
      error: "An internal error occurred",
      code: "INTERNAL_ERROR",
    });
    expect(JSON.stringify(body)).not.toMatch(
      /pat@example.com|secret internals|AuthError/i,
    );
  });
});
