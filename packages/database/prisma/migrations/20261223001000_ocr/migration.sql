-- CreateEnum
CREATE TYPE "OcrStatus" AS ENUM ('PENDING', 'PROCESSING', 'NEEDS_REVIEW', 'CONFIRMED', 'FAILED', 'CANCELLED', 'EXPIRED');

-- AlterTable
ALTER TABLE "UserTicket" ADD COLUMN     "corrections" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "jobId" UUID;

-- CreateTable
CREATE TABLE "OcrJob" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "status" "OcrStatus" NOT NULL DEFAULT 'PENDING',
    "input" BYTEA,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL,
    "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leaseExpiresAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "errorCode" TEXT,
    "engine" TEXT,
    "engineVersion" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OcrJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OcrResult" (
    "jobId" UUID NOT NULL,
    "parsedFields" JSONB NOT NULL,
    "fieldConfidence" JSONB NOT NULL,
    "parserType" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OcrResult_pkey" PRIMARY KEY ("jobId")
);

-- CreateTable
CREATE TABLE "TicketAttachment" (
    "id" UUID NOT NULL,
    "userTicketId" UUID NOT NULL,
    "ownerUserId" UUID NOT NULL,
    "content" BYTEA NOT NULL,
    "mimeType" TEXT NOT NULL DEFAULT 'image/jpeg',
    "fileSize" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TicketAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OcrJob_status_availableAt_idx" ON "OcrJob"("status", "availableAt");

-- CreateIndex
CREATE INDEX "OcrJob_userId_createdAt_idx" ON "OcrJob"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "TicketAttachment_ownerUserId_userTicketId_idx" ON "TicketAttachment"("ownerUserId", "userTicketId");

-- CreateIndex
CREATE UNIQUE INDEX "UserTicket_jobId_key" ON "UserTicket"("jobId");

-- AddForeignKey
ALTER TABLE "UserTicket" ADD CONSTRAINT "UserTicket_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "OcrJob"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OcrJob" ADD CONSTRAINT "OcrJob_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OcrResult" ADD CONSTRAINT "OcrResult_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "OcrJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketAttachment" ADD CONSTRAINT "TicketAttachment_userTicketId_fkey" FOREIGN KEY ("userTicketId") REFERENCES "UserTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

