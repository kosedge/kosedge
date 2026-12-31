-- Retention P4 (additive). Not applied to production in this draft.
-- Runtime uses an in-memory repository; this SQL documents the intended schema.

-- CreateEnum
CREATE TYPE "RetentionWatchlistKind" AS ENUM ('TEAM', 'GAME');

-- CreateEnum
CREATE TYPE "RetentionAlertKind" AS ENUM ('LINE_MOVE', 'GAME_START', 'NEW_INSIGHT');

-- CreateTable
CREATE TABLE "RetentionWatchlistItem" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "RetentionWatchlistKind" NOT NULL,
    "sportKey" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RetentionWatchlistItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RetentionAlertRule" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "RetentionAlertKind" NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "sportKey" TEXT,
    "targetId" TEXT,
    "threshold" DOUBLE PRECISION,
    "leadMinutes" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RetentionAlertRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserRetentionPrefs" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'America/New_York',
    "weeklyDigestDay" TEXT NOT NULL DEFAULT 'monday',
    "weeklyDigestHour" INTEGER NOT NULL DEFAULT 8,
    "alertLineMoves" BOOLEAN NOT NULL DEFAULT true,
    "alertGameStarts" BOOLEAN NOT NULL DEFAULT true,
    "alertNewInsights" BOOLEAN NOT NULL DEFAULT true,
    "defaultSportKey" TEXT NOT NULL DEFAULT 'cfb',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserRetentionPrefs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RetentionWatchlistItem_userId_idx" ON "RetentionWatchlistItem"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "RetentionWatchlistItem_userId_kind_sportKey_targetId_key" ON "RetentionWatchlistItem"("userId", "kind", "sportKey", "targetId");

-- CreateIndex
CREATE INDEX "RetentionAlertRule_userId_idx" ON "RetentionAlertRule"("userId");

-- CreateIndex
CREATE INDEX "RetentionAlertRule_userId_kind_idx" ON "RetentionAlertRule"("userId", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "UserRetentionPrefs_userId_key" ON "UserRetentionPrefs"("userId");
