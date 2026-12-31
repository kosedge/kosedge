import { describe, expect, it } from "vitest";
import { sanitizeOpsPayload } from "@/lib/ops-dashboard/sanitize";

describe("sanitizeOpsPayload", () => {
  it("redacts secret-shaped keys and values", () => {
    const out = sanitizeOpsPayload({
      INTERNAL_API_SECRET: "super-secret-value",
      nested: { apiKey: "abc", ok: true },
      token: "whsec_abc",
      stripe: "sk_live_example",
      note: "no secrets here",
    });
    expect(out.INTERNAL_API_SECRET).toBe("[redacted]");
    expect(out.nested.apiKey).toBe("[redacted]");
    expect(out.token).toBe("[redacted]");
    expect(out.stripe).toBe("[redacted]");
    expect(out.note).toBe("no secrets here");
    expect(out.nested.ok).toBe(true);
  });
});
