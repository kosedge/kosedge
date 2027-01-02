-- UserPreference + OddsFormat: account-DB persistence for Pro onboarding
-- preferences (sports, odds format, timezone). Matches model UserPreference
-- and enum OddsFormat in schema.prisma.
--
-- Additive only. Depends on "User" (integration_base_web_user.sql).
-- Independent of file-only 058-060. Never apply 057 to the account DB.
-- Timestamps are TIMESTAMP(3) (timestamp without time zone), like the other
-- account tables. Apply with session TimeZone=UTC.

-- CreateEnum
CREATE TYPE "OddsFormat" AS ENUM ('AMERICAN', 'DECIMAL', 'FRACTIONAL');

-- CreateTable
CREATE TABLE "UserPreference" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sports" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "oddsFormat" "OddsFormat" NOT NULL DEFAULT 'AMERICAN',
    "timezone" TEXT NOT NULL DEFAULT 'America/New_York',
    "onboardingCompletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserPreference_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UserPreference_userId_key" ON "UserPreference"("userId");

-- CreateIndex
CREATE INDEX "UserPreference_userId_idx" ON "UserPreference"("userId");

-- AddForeignKey
ALTER TABLE "UserPreference" ADD CONSTRAINT "UserPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
