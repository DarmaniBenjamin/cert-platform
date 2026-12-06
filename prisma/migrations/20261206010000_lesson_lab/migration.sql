-- Interactive lessons: every new column is nullable (or has a default), so
-- existing lessons keep working unchanged.

-- AlterTable
ALTER TABLE "Lesson" ADD COLUMN "contentFormat" TEXT;
ALTER TABLE "Lesson" ADD COLUMN "labId" TEXT;
ALTER TABLE "Lesson" ADD COLUMN "labObjectives" TEXT;
ALTER TABLE "Lesson" ADD COLUMN "labTasks" TEXT;

-- CreateTable
CREATE TABLE IF NOT EXISTS "LessonActivity" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "studentId" TEXT NOT NULL,
    "lessonId" TEXT NOT NULL,
    "answers" TEXT NOT NULL DEFAULT '[]',
    "labId" TEXT,
    "labSnapshot" TEXT,
    "labResults" TEXT,
    "labCompletedAt" DATETIME,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "LessonActivity_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "LessonActivity_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "MediaAsset" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "filename" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BLOB NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "LessonActivity_studentId_idx" ON "LessonActivity"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "LessonActivity_studentId_lessonId_key" ON "LessonActivity"("studentId", "lessonId");
