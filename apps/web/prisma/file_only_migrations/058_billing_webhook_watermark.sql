-- FILE ONLY. Do not apply. Not a prisma migrate deploy revision.
-- Additive Stripe webhook watermark + ledger status (billing recovery P14).
-- lastStripeEventId is the same-second tie-break (F1/F5).
-- billingDisputeId / billingDisputeEventCreated gate dispute.closed.
-- StripeWebhookEvent.status uses the Prisma enum (not TEXT).
-- Legacy rows backfill to DONE; new inserts set PROCESSING explicitly (F6).
-- claimToken + claimedAt support atomic reclaim of FAILED / expired PROCESSING.

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "lastStripeEventId" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "billingDisputeId" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "billingDisputeEventCreated" INTEGER;

DO $$ BEGIN
  CREATE TYPE "StripeWebhookEventStatus" AS ENUM ('PROCESSING', 'DONE', 'FAILED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "StripeWebhookEvent" ADD COLUMN IF NOT EXISTS "status" "StripeWebhookEventStatus";
ALTER TABLE "StripeWebhookEvent" ADD COLUMN IF NOT EXISTS "claimToken" TEXT;
ALTER TABLE "StripeWebhookEvent" ADD COLUMN IF NOT EXISTS "claimedAt" TIMESTAMP(3);

-- Existing ledger rows predate claim tokens; treat them as completed.
UPDATE "StripeWebhookEvent"
SET "status" = 'DONE'
WHERE "status" IS NULL;

ALTER TABLE "StripeWebhookEvent"
  ALTER COLUMN "status" SET DEFAULT 'DONE';

ALTER TABLE "StripeWebhookEvent"
  ALTER COLUMN "status" SET NOT NULL;

CREATE INDEX IF NOT EXISTS "StripeWebhookEvent_status_idx" ON "StripeWebhookEvent"("status");
