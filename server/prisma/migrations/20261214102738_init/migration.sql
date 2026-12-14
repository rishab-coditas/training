-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN', 'RECEPTION', 'TA', 'INTERVIEWER', 'KIOSK');

-- CreateEnum
CREATE TYPE "CandidateStatus" AS ENUM ('SCHEDULED', 'WALK_IN_PENDING', 'WALK_IN_APPROVED', 'CHECKED_IN', 'REJECTED', 'COMPLETED', 'NO_SHOW', 'CANCELLED');

-- CreateEnum
CREATE TYPE "RoundType" AS ENUM ('LVL1', 'LVL2', 'MANAGERIAL', 'HR');

-- CreateEnum
CREATE TYPE "RoundResult" AS ENUM ('PENDING', 'PASS', 'REJECT', 'HOLD', 'CANCELLED');

-- CreateEnum
CREATE TYPE "VisitorType" AS ENUM ('CANDIDATE', 'VENDOR', 'OTHER');

-- CreateEnum
CREATE TYPE "VisitStatus" AS ENUM ('WAITING', 'CHECKED_IN', 'CHECKED_OUT', 'DENIED');

-- CreateEnum
CREATE TYPE "VisitChannel" AS ENUM ('KIOSK', 'RECEPTION');

-- CreateEnum
CREATE TYPE "VerificationMethod" AS ENUM ('QR', 'PHOTO_ID', 'NONE');

-- CreateEnum
CREATE TYPE "CardStatus" AS ENUM ('AVAILABLE', 'ISSUED', 'LOST', 'RETIRED');

-- CreateEnum
CREATE TYPE "ImportSource" AS ENUM ('UPLOAD', 'WATCHED_FOLDER', 'GOOGLE_SHEETS');

-- CreateEnum
CREATE TYPE "ImportStatus" AS ENUM ('COMPLETED', 'PARTIAL', 'FAILED');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "failedLogins" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Setting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedBy" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Setting_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "ImportBatch" (
    "id" TEXT NOT NULL,
    "source" "ImportSource" NOT NULL,
    "fileName" TEXT,
    "rowCount" INTEGER NOT NULL,
    "errorCount" INTEGER NOT NULL,
    "status" "ImportStatus" NOT NULL,
    "errors" JSONB,
    "warnings" JSONB,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ImportBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Candidate" (
    "id" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "interviewDate" DATE NOT NULL,
    "status" "CandidateStatus" NOT NULL DEFAULT 'SCHEDULED',
    "visitId" TEXT,
    "sourceBatchId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Candidate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InterviewRound" (
    "id" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "roundType" "RoundType" NOT NULL,
    "scheduledStart" TIMESTAMP(3) NOT NULL,
    "scheduledEnd" TIMESTAMP(3) NOT NULL,
    "panel" TEXT,
    "result" "RoundResult" NOT NULL DEFAULT 'PENDING',
    "resultBy" TEXT,
    "resultAt" TIMESTAMP(3),
    "note" TEXT,

    CONSTRAINT "InterviewRound_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Visit" (
    "id" TEXT NOT NULL,
    "visitorType" "VisitorType" NOT NULL,
    "candidateId" TEXT,
    "fullName" TEXT NOT NULL,
    "phone" TEXT,
    "company" TEXT,
    "purpose" TEXT,
    "hostName" TEXT,
    "channel" "VisitChannel" NOT NULL,
    "priorityTier" INTEGER NOT NULL,
    "verificationMethod" "VerificationMethod" NOT NULL DEFAULT 'NONE',
    "status" "VisitStatus" NOT NULL DEFAULT 'WAITING',
    "arrivedAt" TIMESTAMP(3) NOT NULL,
    "checkedInAt" TIMESTAMP(3),
    "checkedOutAt" TIMESTAMP(3),
    "expectedExitAt" TIMESTAMP(3),
    "leftWithoutResult" BOOLEAN NOT NULL DEFAULT false,
    "backfilled" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" TEXT,

    CONSTRAINT "Visit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Card" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "label" TEXT,
    "status" "CardStatus" NOT NULL DEFAULT 'AVAILABLE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Card_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CardAssignment" (
    "id" TEXT NOT NULL,
    "cardId" TEXT NOT NULL,
    "visitId" TEXT NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL,
    "issuedBy" TEXT NOT NULL,
    "dueBackAt" TIMESTAMP(3) NOT NULL,
    "closed" BOOLEAN NOT NULL DEFAULT false,
    "returnedAt" TIMESTAMP(3),
    "returnedTo" TEXT,
    "lost" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "CardAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "audienceRoles" "Role"[],
    "entityKey" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acknowledgedBy" TEXT,
    "acknowledgedAt" TIMESTAMP(3),

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "actorUserId" TEXT,
    "actorRole" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "details" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Candidate_externalId_key" ON "Candidate"("externalId");

-- CreateIndex
CREATE UNIQUE INDEX "Candidate_visitId_key" ON "Candidate"("visitId");

-- CreateIndex
CREATE INDEX "Candidate_interviewDate_status_idx" ON "Candidate"("interviewDate", "status");

-- CreateIndex
CREATE INDEX "Candidate_phone_idx" ON "Candidate"("phone");

-- CreateIndex
CREATE INDEX "InterviewRound_scheduledStart_idx" ON "InterviewRound"("scheduledStart");

-- CreateIndex
CREATE UNIQUE INDEX "InterviewRound_candidateId_roundType_key" ON "InterviewRound"("candidateId", "roundType");

-- CreateIndex
CREATE INDEX "Visit_status_idx" ON "Visit"("status");

-- CreateIndex
CREATE INDEX "Visit_candidateId_arrivedAt_idx" ON "Visit"("candidateId", "arrivedAt");

-- CreateIndex
CREATE INDEX "Visit_arrivedAt_idx" ON "Visit"("arrivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Card_code_key" ON "Card"("code");

-- CreateIndex
CREATE INDEX "CardAssignment_cardId_idx" ON "CardAssignment"("cardId");

-- CreateIndex
CREATE INDEX "CardAssignment_visitId_idx" ON "CardAssignment"("visitId");

-- CreateIndex
CREATE INDEX "CardAssignment_closed_dueBackAt_idx" ON "CardAssignment"("closed", "dueBackAt");

-- CreateIndex
CREATE INDEX "Notification_type_entityKey_createdAt_idx" ON "Notification"("type", "entityKey", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_actorUserId_idx" ON "AuditLog"("actorUserId");

-- AddForeignKey
ALTER TABLE "Candidate" ADD CONSTRAINT "Candidate_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "Visit"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Candidate" ADD CONSTRAINT "Candidate_sourceBatchId_fkey" FOREIGN KEY ("sourceBatchId") REFERENCES "ImportBatch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InterviewRound" ADD CONSTRAINT "InterviewRound_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Visit" ADD CONSTRAINT "Visit_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CardAssignment" ADD CONSTRAINT "CardAssignment_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "Card"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CardAssignment" ADD CONSTRAINT "CardAssignment_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "Visit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written: Prisma can't express partial unique indexes.
-- A card can have only one open assignment, and a visit can hold only one card at a time.
-- cards.issueCard relies on these to turn a double scan from two desks into a clean 409.
CREATE UNIQUE INDEX "CardAssignment_open_card_key" ON "CardAssignment"("cardId") WHERE "closed" = false;
CREATE UNIQUE INDEX "CardAssignment_open_visit_key" ON "CardAssignment"("visitId") WHERE "closed" = false;
