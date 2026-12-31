import { describe, expect, it } from "vitest";
import { billingLogContext, logPayloadContainsEmail } from "@/lib/billing/log";

describe("billingLogContext", () => {
  it("keeps only the whitelist and never copies email-like fields", () => {
    const ctx = billingLogContext({
      eventId: "evt_1",
      type: "customer.subscription.created",
      result: "stale",
      code: "HANDLER_FAILED",
      livemode: false,
    });
    expect(ctx).toEqual({
      eventId: "evt_1",
      type: "customer.subscription.created",
      result: "stale",
      code: "HANDLER_FAILED",
      livemode: false,
    });
    expect(logPayloadContainsEmail(ctx)).toBe(false);
    expect(
      logPayloadContainsEmail({
        email: "pii-should-not-log@example.com",
      }),
    ).toBe(true);
  });
});
