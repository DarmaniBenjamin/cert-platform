-- Exam labs: simulations inside the timed mock exams. Two new columns on
-- Assessment and two on ExamSession, all with defaults; existing data is not changed.

-- AlterTable
ALTER TABLE "Assessment" ADD COLUMN "examLabs" TEXT;
ALTER TABLE "Assessment" ADD COLUMN "labCount" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "ExamSession" ADD COLUMN "labIds" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "ExamSession" ADD COLUMN "labState" TEXT NOT NULL DEFAULT '{}';
