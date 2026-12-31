import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST, GET } from "@/app/api/waitlist/route";
import { POST as confirmPost } from "@/app/api/waitlist/confirm/route";
import { isWaitlistCaptureEnabled } from "@/lib/waitlist/flags";
import { resetWaitlistMailer } from "@/lib/waitlist/mailer";
import { resetWaitlistRateLimiter } from "@/lib/waitlist/rate-limit";
import { resetWaitlistStore } from "@/lib/waitlist/store";

vi.mock("@/lib/waitlist/flags", async () => {
  const actual = await vi.importActual<typeof import("@/lib/waitlist/flags")>(
    "@/lib/waitlist/flags",
  );
  return {
    ...actual,
    isWaitlistCaptureEnabled: vi.fn(() => false),
  };
});

function joinRequest(
  body: unknown,
  extraHeaders: Record<string, string> = {},
): Request {
  return new Request("http://localhost/api/waitlist", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": extraHeaders["x-forwarded-for"] ?? "198.51.100.10",
      "user-agent": extraHeaders["user-agent"] ?? "waitlist-test",
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  });
}

describe("POST /api/waitlist", () => {
  beforeEach(() => {
    vi.mocked(isWaitlistCaptureEnabled).mockReturnValue(false);
    resetWaitlistStore();
    resetWaitlistMailer();
    resetWaitlistRateLimiter();
  });

  afterEach(() => {
    vi.mocked(isWaitlistCaptureEnabled).mockReturnValue(false);
  });

  it("returns 404 while the feature flag is off (default)", async () => {
    const res = await POST(joinRequest({ email: "a@b.co", consent: true }));
    expect(res.status).toBe(404);
    const data = await res.json();
    expect(data.code).toBe("NOT_FOUND");
  });

  it("GET is 404 while the flag is off", async () => {
    const res = await GET();
    expect(res.status).toBe(404);
  });

  it("rejects invalid email when enabled", async () => {
    vi.mocked(isWaitlistCaptureEnabled).mockReturnValue(true);
    const res = await POST(
      joinRequest({ email: "not-an-email", consent: true }),
    );
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.code).toBe("VALIDATION_ERROR");
  });

  it("rejects missing consent when enabled", async () => {
    vi.mocked(isWaitlistCaptureEnabled).mockReturnValue(true);
    const res = await POST(joinRequest({ email: "a@b.co" }));
    expect(res.status).toBe(400);
  });

  it("accepts a valid join when enabled and does not return a token", async () => {
    vi.mocked(isWaitlistCaptureEnabled).mockReturnValue(true);
    const res = await POST(
      joinRequest({
        email: "Founder@KosEdge.com",
        consent: true,
        foundingMemberInterest: true,
      }),
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.token).toBeUndefined();
    expect(JSON.stringify(data).toLowerCase()).not.toContain(
      "founder@kosedge.com",
    );
  });

  it("rate-limits repeated joins from the same client", async () => {
    vi.mocked(isWaitlistCaptureEnabled).mockReturnValue(true);
    const body = { email: "rate@example.com", consent: true };
    let last: Response | null = null;
    for (let i = 0; i < 6; i += 1) {
      last = await POST(
        joinRequest(
          { ...body, email: `rate${i}@example.com` },
          { "x-forwarded-for": "203.0.113.50" },
        ),
      );
    }
    expect(last).not.toBeNull();
    expect(last!.status).toBe(429);
    const data = await last!.json();
    expect(data.code).toBe("RATE_LIMIT_EXCEEDED");
    expect(last!.headers.get("Retry-After")).toBeTruthy();
  });

  it("does not call an external network from the join handler", async () => {
    vi.mocked(isWaitlistCaptureEnabled).mockReturnValue(true);
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const res = await POST(
      joinRequest({ email: "offline@example.com", consent: true }),
    );
    expect(res.status).toBe(200);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});

describe("POST /api/waitlist/confirm", () => {
  beforeEach(() => {
    vi.mocked(isWaitlistCaptureEnabled).mockReturnValue(false);
    resetWaitlistStore();
    resetWaitlistMailer();
    resetWaitlistRateLimiter();
  });

  it("returns 404 while the flag is off", async () => {
    const res = await confirmPost(
      new Request("http://localhost/api/waitlist/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "aa".repeat(16) }),
      }),
    );
    expect(res.status).toBe(404);
  });

  it("rejects a malformed token when enabled", async () => {
    vi.mocked(isWaitlistCaptureEnabled).mockReturnValue(true);
    const res = await confirmPost(
      new Request("http://localhost/api/waitlist/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "nope" }),
      }),
    );
    expect(res.status).toBe(400);
  });
});
