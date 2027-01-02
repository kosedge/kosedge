import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/ping/route";

const SENSITIVE_KEY_RE =
  /secret|password|token|dsn|database|auth|key|cookie|stripe|credential|env|stack|connection/i;

describe("GET /api/ping", () => {
  it("returns 200 with a public liveness body and no sensitive keys", async () => {
    const response = await GET();
    const body: unknown = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/application\/json/);
    expect(body).toEqual({
      ok: true,
      ts: expect.any(Number),
    });

    const record = body as Record<string, unknown>;
    expect(Object.keys(record).sort()).toEqual(["ok", "ts"]);
    expect(Number.isFinite(record.ts)).toBe(true);
    expect(record.ts).toBeGreaterThan(1_700_000_000_000);

    for (const key of Object.keys(record)) {
      expect(key).not.toMatch(SENSITIVE_KEY_RE);
    }

    const serialized = JSON.stringify(body);
    expect(serialized).not.toMatch(/postgres(ql)?:\/\//i);
    expect(serialized).not.toMatch(/BEGIN (RSA |OPENSSH )?PRIVATE KEY/);
  });
});
