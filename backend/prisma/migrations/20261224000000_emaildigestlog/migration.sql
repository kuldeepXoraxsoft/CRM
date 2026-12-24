-- 1) When a task was completed (needed for "completed today" in reports / emails)
ALTER TABLE "AssignedTask" ADD COLUMN "completedAt" TIMESTAMP(3);

-- Best available value for tasks that are already completed
UPDATE "AssignedTask" SET "completedAt" = "updatedAt" WHERE "status" = 'Completed';

CREATE INDEX "AssignedTask_status_completedAt_idx" ON "AssignedTask"("status", "completedAt");

-- 2) Send-once lock for scheduled email digests
CREATE TABLE "EmailDigestLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "dateKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailDigestLog_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "EmailDigestLog_userId_kind_dateKey_key" ON "EmailDigestLog"("userId", "kind", "dateKey");

ALTER TABLE "EmailDigestLog" ADD CONSTRAINT "EmailDigestLog_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;