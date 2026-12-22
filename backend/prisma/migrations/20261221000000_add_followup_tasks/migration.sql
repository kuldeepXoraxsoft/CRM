-- Follow-ups become a task type. Completing a FOLLOW_UP task sets the linked
-- account's / lead's next follow-up date to "nextFollowUpDate".

CREATE TYPE "TaskType" AS ENUM ('TASK', 'FOLLOW_UP');

ALTER TABLE "AssignedTask" ADD COLUMN "type" "TaskType" NOT NULL DEFAULT 'TASK';
ALTER TABLE "AssignedTask" ADD COLUMN "nextFollowUpDate" TIMESTAMP(3);

-- A follow-up must always say when the next one is
ALTER TABLE "AssignedTask" ADD CONSTRAINT "AssignedTask_followup_date_check"
  CHECK ("type" <> 'FOLLOW_UP' OR "nextFollowUpDate" IS NOT NULL);

CREATE INDEX "AssignedTask_type_status_idx" ON "AssignedTask"("type", "status");
