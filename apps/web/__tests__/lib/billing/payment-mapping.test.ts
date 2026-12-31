import { describe, expect, it } from "vitest";
import {
  PENDING_DISPUTE_ALERT_MS,
  pendingDisputesOlderThanOneHour,
} from "@/lib/billing/payment-mapping";

describe("pendingDisputesOlderThanOneHour", () => {
  const now = new Date("2026-12-31T12:00:00.000Z");

  it("lists only pending disputes older than one hour without PII", () => {
    const fresh = new Date(now.getTime() - PENDING_DISPUTE_ALERT_MS + 1_000);
    const stale = new Date(now.getTime() - PENDING_DISPUTE_ALERT_MS - 1_000);
    const rows = pendingDisputesOlderThanOneHour(
      [
        { disputeId: "dp_fresh", createdAt: fresh },
        { disputeId: "dp_stale", createdAt: stale },
      ],
      now,
    );
    expect(rows).toEqual([
      { disputeId: "dp_stale", createdAt: stale.toISOString() },
    ]);
    expect(JSON.stringify(rows)).not.toContain("@");
  });
});
