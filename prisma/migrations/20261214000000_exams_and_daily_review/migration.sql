-- Timed mock exams, the daily review quiz, the student's active course, email
-- changes and the welcome tour. Three new tables and six new columns (all
-- optional); existing data is not changed.

-- AlterTable
ALTER TABLE "Student" ADD COLUMN "activeCourseId" TEXT;
ALTER TABLE "Student" ADD COLUMN "pendingEmail" TEXT;
ALTER TABLE "Student" ADD COLUMN "tourSeenAt" DATETIME;

-- AlterTable
ALTER TABLE "Assessment" ADD COLUMN "timeLimitMinutes" INTEGER;
ALTER TABLE "Assessment" ADD COLUMN "domainWeights" TEXT;

-- AlterTable
ALTER TABLE "AssessmentAttempt" ADD COLUMN "domainScores" TEXT;

-- CreateTable
CREATE TABLE "ExamSession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "studentId" TEXT NOT NULL,
    "assessmentId" TEXT NOT NULL,
    "questionIds" TEXT NOT NULL,
    "answers" TEXT NOT NULL DEFAULT '{}',
    "flagged" TEXT NOT NULL DEFAULT '[]',
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" DATETIME,
    "submittedAt" DATETIME,
    "attemptId" TEXT,
    CONSTRAINT "ExamSession_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ExamSession_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "Assessment" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DailyReview" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "studentId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "questionIds" TEXT NOT NULL,
    "queue" TEXT NOT NULL,
    "firstTry" TEXT NOT NULL DEFAULT '{}',
    "completedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DailyReview_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ReviewStat" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "studentId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "seen" INTEGER NOT NULL DEFAULT 0,
    "wrong" INTEGER NOT NULL DEFAULT 0,
    "lastRight" BOOLEAN NOT NULL DEFAULT true,
    "lastSeenAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ReviewStat_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ReviewStat_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "ExamSession_studentId_assessmentId_idx" ON "ExamSession"("studentId", "assessmentId");

-- CreateIndex
CREATE UNIQUE INDEX "DailyReview_studentId_day_key" ON "DailyReview"("studentId", "day");

-- CreateIndex
CREATE UNIQUE INDEX "ReviewStat_studentId_questionId_key" ON "ReviewStat"("studentId", "questionId");
