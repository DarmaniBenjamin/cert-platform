-- Exam simulator: one-way mock exams with a booking verdict.
ALTER TABLE "Assessment" ADD COLUMN "mode" TEXT NOT NULL DEFAULT 'practice';
ALTER TABLE "ExamSession" ADD COLUMN "reached" INTEGER NOT NULL DEFAULT 0;
