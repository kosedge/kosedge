-- FILE ONLY. Do not apply. Not a prisma migrate deploy revision.
-- Closed-dispute ledger + pending closed status (P14 delta-4).
-- dispute.created must not reopen a dispute id already recorded as closed.
-- Unresolved dispute.closed is stored pending (closed=true) until the join completes.

ALTER TABLE "StripePendingDispute" ADD COLUMN IF NOT EXISTS "status" TEXT;
ALTER TABLE "StripePendingDispute" ADD COLUMN IF NOT EXISTS "closed" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS "StripeClosedDispute" (
  "disputeId" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "eventCreated" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StripeClosedDispute_pkey" PRIMARY KEY ("disputeId")
);
