-- FILE ONLY. Do not apply. Not a prisma migrate deploy revision.
-- Additive payment mapping, refundRevokedAt, pending checkout (P14 delta-2).
-- refundRevokedAt is the grant-write predicate (B2).
-- StripePaymentMapping resolves unexpanded charge / PI ids (B3).
-- StripePendingCheckout holds a 30-minute checkout idempotency lease.

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "refundRevokedAt" TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS "StripePaymentMapping" (
  "id" TEXT NOT NULL,
  "chargeId" TEXT,
  "paymentIntentId" TEXT,
  "userId" TEXT NOT NULL,
  "subscriptionId" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StripePaymentMapping_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "StripePaymentMapping_chargeId_key"
  ON "StripePaymentMapping"("chargeId");
CREATE UNIQUE INDEX IF NOT EXISTS "StripePaymentMapping_paymentIntentId_key"
  ON "StripePaymentMapping"("paymentIntentId");
CREATE INDEX IF NOT EXISTS "StripePaymentMapping_userId_idx"
  ON "StripePaymentMapping"("userId");
CREATE INDEX IF NOT EXISTS "StripePaymentMapping_subscriptionId_idx"
  ON "StripePaymentMapping"("subscriptionId");

DO $$ BEGIN
  ALTER TABLE "StripePaymentMapping"
    ADD CONSTRAINT "StripePaymentMapping_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "StripePendingCheckout" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "plan" TEXT NOT NULL,
  "sessionId" TEXT,
  "idempotencyKey" TEXT NOT NULL,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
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
