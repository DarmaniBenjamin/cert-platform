-- StudentCourseProgress is in schema.prisma (resume learning) but no earlier migration
-- created it. IF NOT EXISTS makes this safe on databases that already have the table
-- (for example from `prisma db push`) and creates it on databases that don't.

-- CreateTable
CREATE TABLE IF NOT EXISTS "StudentCourseProgress" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "studentId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "lastLessonId" TEXT,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "StudentCourseProgress_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "StudentCourseProgress_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "StudentCourseProgress_lastLessonId_fkey" FOREIGN KEY ("lastLessonId") REFERENCES "Lesson" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "StudentCourseProgress_studentId_idx" ON "StudentCourseProgress"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "StudentCourseProgress_studentId_courseId_key" ON "StudentCourseProgress"("studentId", "courseId");
