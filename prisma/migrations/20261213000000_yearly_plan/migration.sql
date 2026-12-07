-- Yearly plan option. One new column; every existing subscription stays monthly.

-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN "interval" TEXT NOT NULL DEFAULT 'month';
