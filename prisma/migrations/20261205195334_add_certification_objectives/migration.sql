-- CreateTable
CREATE TABLE "CertificationObjective" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0,
    "courseId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "CertificationObjective_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ModuleObjective" (
    "moduleId" TEXT NOT NULL,
    "objectiveId" TEXT NOT NULL,

    PRIMARY KEY ("moduleId", "objectiveId"),
    CONSTRAINT "ModuleObjective_moduleId_fkey" FOREIGN KEY ("moduleId") REFERENCES "Module" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ModuleObjective_objectiveId_fkey" FOREIGN KEY ("objectiveId") REFERENCES "CertificationObjective" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "LessonObjective" (
    "lessonId" TEXT NOT NULL,
    "objectiveId" TEXT NOT NULL,

    PRIMARY KEY ("lessonId", "objectiveId"),
    CONSTRAINT "LessonObjective_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "LessonObjective_objectiveId_fkey" FOREIGN KEY ("objectiveId") REFERENCES "CertificationObjective" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "QuestionObjective" (
    "questionId" TEXT NOT NULL,
    "objectiveId" TEXT NOT NULL,

    PRIMARY KEY ("questionId", "objectiveId"),
    CONSTRAINT "QuestionObjective_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "QuestionObjective_objectiveId_fkey" FOREIGN KEY ("objectiveId") REFERENCES "CertificationObjective" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "CertificationObjective_courseId_position_idx" ON "CertificationObjective"("courseId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "CertificationObjective_courseId_code_key" ON "CertificationObjective"("courseId", "code");
