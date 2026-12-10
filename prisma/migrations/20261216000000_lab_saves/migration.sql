-- Live save for standalone labs: one new table holding each student's latest
-- configuration per lab. Existing data is not changed.

-- CreateTable
CREATE TABLE "LabSave" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "studentId" TEXT NOT NULL,
    "labId" TEXT NOT NULL,
    "snapshot" TEXT NOT NULL,
    "savedAt" DATETIME NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "LabSave_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "LabSave_studentId_idx" ON "LabSave"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "LabSave_studentId_labId_key" ON "LabSave"("studentId", "labId");
