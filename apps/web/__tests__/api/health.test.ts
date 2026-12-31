import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/health/route";

const SENSITIVE_KEY_RE =
  /secret|password|token|dsn|database|auth|key|cookie|stripe|credential|env|stack|connection/i;

describe("GET /api/health", () => {
  it("returns 200 with a public liveness body and no secrets or DB fields", async () => {
    const response = await GET();
    const body: unknown = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/application\/json/);
    expect(body).toEqual({
      ok: true,
      service: "web",
    });

    const record = body as Record<string, unknown>;
    expect(Object.keys(record).sort()).toEqual(["ok", "service"]);

    for (const key of Object.keys(record)) {
      expect(key).not.toMatch(SENSITIVE_KEY_RE);
    }

    const serialized = JSON.stringify(body);
    expect(serialized).not.toMatch(/postgres(ql)?:\/\//i);
    expect(serialized).not.toMatch(/BEGIN (RSA |OPENSSH )?PRIVATE KEY/);
  });
});
