-- Student account security: email verification and one-time email links
-- (password reset, email verification). Adds one column and one table; no data changes.

-- AlterTable
ALTER TABLE "Student" ADD COLUMN "emailVerifiedAt" DATETIME;

-- CreateTable
CREATE TABLE "StudentToken" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "studentId" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "usedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StudentToken_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "StudentToken_tokenHash_key" ON "StudentToken"("tokenHash");

-- CreateIndex
CREATE INDEX "StudentToken_studentId_purpose_idx" ON "StudentToken"("studentId", "purpose");

-- CreateIndex
CREATE INDEX "StudentToken_expiresAt_idx" ON "StudentToken"("expiresAt");
