-- Exam simulator proctoring: times the student left the exam, and whether that ended it.
ALTER TABLE "ExamSession" ADD COLUMN "strikes" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ExamSession" ADD COLUMN "endedBy" TEXT;
