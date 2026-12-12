-- Why each answer option is right or wrong, shown when students review their answers.
-- Adds one optional column; existing options keep working without it.

-- AlterTable
ALTER TABLE "AnswerOption" ADD COLUMN "why" TEXT;
