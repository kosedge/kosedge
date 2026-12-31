-- Additive account-lifecycle tables (password-reset / email-verify tokens
-- and export/delete request stubs). Does not alter existing columns.
--
-- Operator check (names only): User table must already exist. schema.prisma
-- has User/Account/Session/VerificationToken, but 20260129194513_init does
-- not create them. Confirm those tables exist before applying this migration.

-- CreateEnum
CREATE TYPE "AccountTokenPurpose" AS ENUM ('PASSWORD_RESET', 'EMAIL_VERIFICATION');

-- CreateEnum
CREATE TYPE "AccountDataRequestType" AS ENUM ('EXPORT', 'DELETE');

-- CreateEnum
CREATE TYPE "AccountDataRequestStatus" AS ENUM ('RECEIVED', 'PROCESSING', 'COMPLETED', 'REJECTED');

-- CreateTable
CREATE TABLE "AccountLifecycleToken" (
    "id" TEXT NOT NULL,
    "purpose" "AccountTokenPurpose" NOT NULL,
    "email" TEXT NOT NULL,
    "userId" TEXT,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccountLifecycleToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccountDataRequest" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "AccountDataRequestType" NOT NULL,
    "status" "AccountDataRequestStatus" NOT NULL DEFAULT 'RECEIVED',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AccountDataRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AccountLifecycleToken_tokenHash_key" ON "AccountLifecycleToken"("tokenHash");

-- CreateIndex
CREATE INDEX "AccountLifecycleToken_email_purpose_idx" ON "AccountLifecycleToken"("email", "purpose");

-- CreateIndex
CREATE INDEX "AccountLifecycleToken_expiresAt_idx" ON "AccountLifecycleToken"("expiresAt");

-- CreateIndex
CREATE INDEX "AccountDataRequest_userId_createdAt_idx" ON "AccountDataRequest"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "AccountLifecycleToken" ADD CONSTRAINT "AccountLifecycleToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountDataRequest" ADD CONSTRAINT "AccountDataRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
