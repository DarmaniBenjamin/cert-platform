-- Free courses: a course marked free is open to every signed-in student, with
-- no plan or trial. Adds one column with a default; existing data is not changed.

-- AlterTable
ALTER TABLE "Course" ADD COLUMN "isFree" BOOLEAN NOT NULL DEFAULT false;
