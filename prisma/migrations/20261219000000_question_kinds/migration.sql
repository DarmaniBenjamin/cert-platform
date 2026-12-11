-- Question formats for practice exams: "choose two", put in order, and match.
-- Adds three columns with defaults; every existing question stays a single-answer question.

-- AlterTable
ALTER TABLE "Question" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'single';

-- AlterTable
ALTER TABLE "AnswerOption" ADD COLUMN "position" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "AnswerOption" ADD COLUMN "match" TEXT;
