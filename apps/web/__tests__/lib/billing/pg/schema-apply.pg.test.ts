import { describe, expect, it } from "vitest";
import {
  LEGACY_ACTIVE_ID,
  LEGACY_EXPIRED_ID,
  assertNfl057Columns,
  assertNfl057Ledger,
  diffBillingSchemaVsPrisma,
} from "./apply-schema";
import { readBillingPgState } from "./pg-state";
import pg from "pg";

const required = process.env.BILLING_PG_INTEGRATION === "1";

describe.skipIf(!required)(
  "billing file-only migrations on real Postgres",
  () => {
    it("applies 057–060 in order and matches the Prisma billing schema", async () => {
      const state = readBillingPgState();
      expect(state.skipped).toBe(false);
      if (state.skipped) return;

      const mismatches = await diffBillingSchemaVsPrisma(state.url);
      expect(mismatches).toEqual([]);

      expect(await assertNfl057Columns(state.url)).toEqual([]);
      expect(await assertNfl057Ledger(state.url)).toBe(true);

      const client = new pg.Client({ connectionString: state.url });
      await client.connect();
      try {
        const expired = await client.query<{
          refundRevokedAt: Date | null;
          subscriptionStatus: string;
        }>(
          `SELECT "refundRevokedAt", "subscriptionStatus" FROM "User" WHERE "id" = $1`,
          [LEGACY_EXPIRED_ID],
        );
        const active = await client.query<{
          refundRevokedAt: Date | null;
          subscriptionStatus: string;
        }>(
          `SELECT "refundRevokedAt", "subscriptionStatus" FROM "User" WHERE "id" = $1`,
          [LEGACY_ACTIVE_ID],
        );
        expect(expired.rows).toHaveLength(1);
        expect(expired.rows[0].subscriptionStatus).toBe("EXPIRED");
        expect(expired.rows[0].refundRevokedAt).toBeInstanceOf(Date);
        expect(active.rows).toHaveLength(1);
        expect(active.rows[0].subscriptionStatus).toBe("ACTIVE");
        expect(active.rows[0].refundRevokedAt).toBeNull();
      } finally {
        await client.end();
      }
    });
  },
);
