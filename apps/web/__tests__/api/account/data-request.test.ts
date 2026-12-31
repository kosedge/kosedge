import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();
vi.mock("@/lib/auth", () => ({
  auth: () => authMock(),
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
import { NoOpMailSender } from "@/lib/auth/mail-sender";

describe("POST/GET /api/account/data-request", () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
    const res = await POST(
      new Request("http://localhost/api/account/data-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "export" }),
      }),
    );
    expect(res.status).toBe(401);
  });

  it("records an authenticated export request without fulfilling it", async () => {
    authMock.mockResolvedValue({ user: { id: "user-1" } });
    const res = await POST(
      new Request("http://localhost/api/account/data-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "export" }),
      }),
    );
    const body = await res.json();
    expect(res.status).toBe(201);
    expect(body.status).toBe("received");
    expect(body.type).toBe("export");
    expect(body.message).toContain("not implemented");

    const listed = await GET();
    const listBody = await listed.json();
    expect(listBody.requests).toHaveLength(1);
    expect(listBody.requests[0].type).toBe("export");
  });
});
