-- Course importer: import records and objective links for lessons and questions.
-- New tables only; nothing existing changes.

-- CreateTable
CREATE TABLE IF NOT EXISTS "LessonObjective" (
    "lessonId" TEXT NOT NULL,
    "objectiveId" TEXT NOT NULL,

    PRIMARY KEY ("lessonId", "objectiveId"),
    CONSTRAINT "LessonObjective_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "LessonObjective_objectiveId_fkey" FOREIGN KEY ("objectiveId") REFERENCES "CertificationObjective" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "QuestionObjective" (
    "questionId" TEXT NOT NULL,
    "objectiveId" TEXT NOT NULL,

    PRIMARY KEY ("questionId", "objectiveId"),
    CONSTRAINT "QuestionObjective_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "QuestionObjective_objectiveId_fkey" FOREIGN KEY ("objectiveId") REFERENCES "CertificationObjective" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ContentImport" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "key" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "recordId" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "importedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "LessonObjective_objectiveId_idx" ON "LessonObjective"("objectiveId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "QuestionObjective_objectiveId_idx" ON "QuestionObjective"("objectiveId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "ContentImport_key_key" ON "ContentImport"("key");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ContentImport_kind_recordId_idx" ON "ContentImport"("kind", "recordId");
