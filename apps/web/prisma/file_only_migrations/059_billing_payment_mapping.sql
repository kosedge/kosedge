-- FILE ONLY. Do not apply. Not a prisma migrate deploy revision.
-- Additive join maps, pending dispute, refundRevokedAt, pending checkout (P14 delta-3).
-- refundRevokedAt is the grant-write predicate (B2).
-- Join: invoice id → user/sub; PI id → invoice; charge id → PI.
-- StripePendingCheckout holds a 30-minute checkout idempotency lease.

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "refundRevokedAt" TIMESTAMP(3);

-- Legacy EXPIRED rows that predate refundRevokedAt: treat as refund-revoked so
-- checkout/subscription cannot silently re-grant without a newer different sub.
UPDATE "User"
SET "refundRevokedAt" = COALESCE("refundRevokedAt", "updatedAt", NOW())
WHERE "subscriptionStatus" = 'EXPIRED'
  AND "refundRevokedAt" IS NULL;

CREATE TABLE IF NOT EXISTS "StripeInvoiceMap" (
  "invoiceId" TEXT NOT NULL,
  "customerId" TEXT,
  "subscriptionId" TEXT,
  "userId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StripeInvoiceMap_pkey" PRIMARY KEY ("invoiceId")
);

CREATE INDEX IF NOT EXISTS "StripeInvoiceMap_userId_idx"
  ON "StripeInvoiceMap"("userId");
CREATE INDEX IF NOT EXISTS "StripeInvoiceMap_customerId_idx"
  ON "StripeInvoiceMap"("customerId");

DO $$ BEGIN
  ALTER TABLE "StripeInvoiceMap"
    ADD CONSTRAINT "StripeInvoiceMap_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "StripePaymentIntentMap" (
  "paymentIntentId" TEXT NOT NULL,
  "invoiceId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StripePaymentIntentMap_pkey" PRIMARY KEY ("paymentIntentId")
);

CREATE INDEX IF NOT EXISTS "StripePaymentIntentMap_invoiceId_idx"
  ON "StripePaymentIntentMap"("invoiceId");

CREATE TABLE IF NOT EXISTS "StripeChargeMap" (
  "chargeId" TEXT NOT NULL,
  "paymentIntentId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StripeChargeMap_pkey" PRIMARY KEY ("chargeId")
);

CREATE INDEX IF NOT EXISTS "StripeChargeMap_paymentIntentId_idx"
  ON "StripeChargeMap"("paymentIntentId");

CREATE TABLE IF NOT EXISTS "StripePendingDispute" (
  "disputeId" TEXT NOT NULL,
  "chargeId" TEXT,
  "paymentIntentId" TEXT,
  "eventCreated" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StripePendingDispute_pkey" PRIMARY KEY ("disputeId")
);

CREATE INDEX IF NOT EXISTS "StripePendingDispute_chargeId_idx"
  ON "StripePendingDispute"("chargeId");
CREATE INDEX IF NOT EXISTS "StripePendingDispute_paymentIntentId_idx"
  ON "StripePendingDispute"("paymentIntentId");
CREATE INDEX IF NOT EXISTS "StripePendingDispute_createdAt_idx"
  ON "StripePendingDispute"("createdAt");

CREATE TABLE IF NOT EXISTS "StripePendingCheckout" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "plan" TEXT NOT NULL,
  "sessionId" TEXT,
  "stripeExpiresAt" TIMESTAMP(3),
  "idempotencyKey" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StripePendingCheckout_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "StripePendingCheckout_idempotencyKey_key"
  ON "StripePendingCheckout"("idempotencyKey");
CREATE UNIQUE INDEX IF NOT EXISTS "StripePendingCheckout_userId_plan_key"
  ON "StripePendingCheckout"("userId", "plan");
CREATE INDEX IF NOT EXISTS "StripePendingCheckout_userId_idx"
  ON "StripePendingCheckout"("userId");
CREATE INDEX IF NOT EXISTS "StripePendingCheckout_expiresAt_idx"
  ON "StripePendingCheckout"("expiresAt");

DO $$ BEGIN
  ALTER TABLE "StripePendingCheckout"
    ADD CONSTRAINT "StripePendingCheckout_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
