import { describe, expect, it } from "vitest";
import {
  assertTestModeClosedDisputeBackfill,
  closedDisputeBackfillRow,
  isClosedDisputeBackfillStatus,
  runClosedDisputeBackfill,
} from "@/lib/billing/closed-dispute-backfill";

describe("closed-dispute backfill (file-only, no Stripe HTTP)", () => {
  it("accepts won, lost, closed, and warning_closed", () => {
    expect(isClosedDisputeBackfillStatus("won")).toBe(true);
    expect(isClosedDisputeBackfillStatus("lost")).toBe(true);
    expect(isClosedDisputeBackfillStatus("closed")).toBe(true);
    expect(isClosedDisputeBackfillStatus("warning_closed")).toBe(true);
    expect(isClosedDisputeBackfillStatus("needs_response")).toBe(false);
    expect(isClosedDisputeBackfillStatus("under_review")).toBe(false);
  });

  it("maps a closed Stripe dispute to an upsert row", () => {
    expect(
      closedDisputeBackfillRow({
        id: "dp_hist_1",
        status: "won",
        created: 1_700_000_000,
      }),
    ).toEqual({
      disputeId: "dp_hist_1",
      status: "won",
      eventCreated: 1_700_000_000,
    });
  });

  it("skips open or malformed disputes", () => {
    expect(
      closedDisputeBackfillRow({
        id: "dp_open",
        status: "needs_response",
        created: 1,
      }),
    ).toBeNull();
    expect(
      closedDisputeBackfillRow({ id: "", status: "won", created: 1 }),
    ).toBeNull();
    expect(
      closedDisputeBackfillRow({
        id: "dp_bad_created",
        status: "lost",
        created: 0,
      }),
    ).toBeNull();
  });

  it("refuses live mode and non-test keys", () => {
    expect(() =>
      assertTestModeClosedDisputeBackfill({
        liveEnabled: true,
        secretKey: "sk_test_abc",
      }),
    ).toThrow(/STRIPE_LIVE_ENABLED/);
    expect(() =>
      assertTestModeClosedDisputeBackfill({
        liveEnabled: false,
        secretKey: "sk_live_abc",
      }),
    ).toThrow(/sk_test_/);
  });

  it("dry-run counts closed rows without calling upsert", async () => {
    const upserted: string[] = [];
    const result = await runClosedDisputeBackfill({
      apply: false,
      listDisputes: async () => [
        { id: "dp_1", status: "won", created: 10 },
        { id: "dp_2", status: "needs_response", created: 11 },
        { id: "dp_3", status: "lost", created: 12 },
      ],
      upsert: async (row) => {
        upserted.push(row.disputeId);
      },
    });
    expect(result).toEqual({ considered: 3, upserted: 2, skipped: 1 });
    expect(upserted).toEqual([]);
  });

  it("apply upserts closed rows only", async () => {
    const upserted: string[] = [];
    const result = await runClosedDisputeBackfill({
      apply: true,
      listDisputes: async () => [
        { id: "dp_1", status: "closed", created: 10 },
        { id: "dp_2", status: "warning_closed", created: 11 },
      ],
      upsert: async (row) => {
        upserted.push(`${row.disputeId}:${row.status}:${row.eventCreated}`);
      },
    });
    expect(result.upserted).toBe(2);
    expect(upserted).toEqual(["dp_1:closed:10", "dp_2:warning_closed:11"]);
  });
});
