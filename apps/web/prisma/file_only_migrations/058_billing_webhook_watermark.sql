-- FILE ONLY. Do not apply. Not a prisma migrate deploy revision.
-- Additive Stripe webhook watermark + ledger status (billing recovery P14).
-- lastStripeEventId is the same-second tie-break (F1/F5).
-- billingDisputeId / billingDisputeEventCreated gate dispute.closed (F2).
-- StripeWebhookEvent.status lets FAILED / stuck PROCESSING rows reprocess (F6).

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "lastStripeEventId" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "billingDisputeId" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "billingDisputeEventCreated" INTEGER;

ALTER TABLE "StripeWebhookEvent" ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'PROCESSING';

CREATE INDEX IF NOT EXISTS "StripeWebhookEvent_status_idx" ON "StripeWebhookEvent"("status");
