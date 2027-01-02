import { beforeEach, describe, expect, it, vi } from "vitest";

const { authMock, findUniqueMock, compareMock } = vi.hoisted(() => ({
  authMock: vi.fn(),
  findUniqueMock: vi.fn(),
  compareMock: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  auth: () => authMock(),
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    user: {
      findUnique: (...args: unknown[]) => findUniqueMock(...args),
    },
  },
}));

vi.mock("@/lib/auth/password", () => ({
  comparePasswordOrDummy: (...args: unknown[]) => compareMock(...args),
}));

import { GET, POST } from "@/app/api/account/data-request/route";
import {
  createAccountLifecycle,
  setAccountLifecycleForTests,
} from "@/lib/auth/account-lifecycle";
import {
  MemoryAccountLifecycleStore,
  createMemoryIssueRateLimiter,
} from "@/lib/auth/account-lifecycle-store";
import { resetDeleteReauthLimiterForTests } from "@/lib/auth/delete-reauth-limit";
import { NoOpMailSender } from "@/lib/auth/mail-sender";

function req(
  method: "GET" | "POST",
  body?: unknown,
  extra: {
    origin?: string | null;
    referer?: string;
    fetchSite?: string;
  } = {},
) {
  const headers = new Headers();
  if (method === "POST") headers.set("Content-Type", "application/json");
  if (extra.origin !== null) {
    headers.set("Origin", extra.origin ?? "http://localhost");
  }
  if (extra.referer) headers.set("Referer", extra.referer);
  if (extra.fetchSite) headers.set("Sec-Fetch-Site", extra.fetchSite);
  return new Request("http://localhost/api/account/data-request", {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

describe("POST/GET /api/account/data-request", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetDeleteReauthLimiterForTests();
    compareMock.mockResolvedValue(false);
    findUniqueMock.mockResolvedValue({ password: "hashed" });
    setAccountLifecycleForTests(
      createAccountLifecycle({
        store: new MemoryAccountLifecycleStore(),
        mailer: new NoOpMailSender(),
        rateLimiter: createMemoryIssueRateLimiter(),
      }),
    );
  });

  it("rejects unauthenticated requests", async () => {
    authMock.mockResolvedValue(null);
    const res = await POST(req("POST", { type: "export" }));
    expect(res.status).toBe(401);
  });

  it("rejects cross-origin POST without enumerating the session", async () => {
    authMock.mockResolvedValue({ user: { id: "user-1" } });
    const res = await POST(
      req("POST", { type: "export" }, { origin: "https://evil.example" }),
    );
    const body = await res.json();
    expect(res.status).toBe(403);
    expect(body.error).toBe("Request failed. Please try again.");
    expect(body.code).toBe("CSRF");
  });

  it("rejects POST when Origin and Referer are missing", async () => {
    authMock.mockResolvedValue({ user: { id: "user-1" } });
    const res = await POST(req("POST", { type: "export" }, { origin: null }));
    expect(res.status).toBe(403);
  });

  it("records an authenticated export request without fulfilling it", async () => {
    authMock.mockResolvedValue({ user: { id: "user-1" } });
    const res = await POST(req("POST", { type: "export" }));
    const body = await res.json();
    expect(res.status).toBe(201);
    expect(body.status).toBe("received");
    expect(body.type).toBe("export");
    expect(body.message).toContain("not implemented");
    expect(compareMock).not.toHaveBeenCalled();

    const listed = await GET(req("GET"));
    const listBody = await listed.json();
    expect(listBody.requests).toHaveLength(1);
    expect(listBody.requests[0].type).toBe("export");
  });

  it("rejects delete without a matching password and does not insert", async () => {
    authMock.mockResolvedValue({ user: { id: "user-1" } });
    compareMock.mockResolvedValue(false);
    const res = await POST(
      req("POST", { type: "delete", confirmPassword: "wrong" }),
    );
    expect(res.status).toBe(401);
    const listed = await GET(req("GET"));
    expect((await listed.json()).requests).toHaveLength(0);
  });

  it("records delete as received after reauth and still does not fulfill", async () => {
    authMock.mockResolvedValue({ user: { id: "user-1" } });
    compareMock.mockResolvedValue(true);
    const res = await POST(
      req("POST", { type: "delete", confirmPassword: "password123" }),
    );
    const body = await res.json();
    expect(res.status).toBe(201);
    expect(body.status).toBe("received");
    expect(body.message).toContain("not implemented");
    expect(compareMock).toHaveBeenCalledWith("password123", "hashed");
  });

  it("rejects GET from a cross-site fetch", async () => {
    authMock.mockResolvedValue({ user: { id: "user-1" } });
    const res = await GET(
      req("GET", undefined, {
        origin: "http://localhost",
        fetchSite: "cross-site",
      }),
    );
    expect(res.status).toBe(403);
  });

  it("rate-limits delete reauth before bcrypt after five failed attempts", async () => {
    authMock.mockResolvedValue({ user: { id: "user-1" } });
    compareMock.mockResolvedValue(false);
    for (let i = 0; i < 5; i += 1) {
      const res = await POST(
        req("POST", { type: "delete", confirmPassword: "wrong" }),
      );
      expect(res.status).toBe(401);
    }
    expect(compareMock).toHaveBeenCalledTimes(5);
    const limited = await POST(
      req("POST", { type: "delete", confirmPassword: "wrong" }),
    );
    const body = await limited.json();
    expect(limited.status).toBe(429);
    expect(body.error).toBe("Request failed. Please try again.");
    expect(compareMock).toHaveBeenCalledTimes(5);
  });
});
