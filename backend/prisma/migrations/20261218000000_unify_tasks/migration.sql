-- Unify To-dos and Assigned Tasks into a single Task model (table "AssignedTask").
--   * "managerNotes" becomes "description" (employees create tasks too)
--   * tasks can optionally be linked to ONE account or ONE lead
--   * existing personal to-dos are copied over as self-assigned tasks, then "Todo" is dropped

-- 1) Column rename (data preserved)
ALTER TABLE "AssignedTask" RENAME COLUMN "managerNotes" TO "description";

-- 2) Optional CRM links
ALTER TABLE "AssignedTask" ADD COLUMN "accountId" TEXT;
ALTER TABLE "AssignedTask" ADD COLUMN "leadId" TEXT;

ALTER TABLE "AssignedTask" ADD CONSTRAINT "AssignedTask_accountId_fkey"
  FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AssignedTask" ADD CONSTRAINT "AssignedTask_leadId_fkey"
  FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- A task may point at an account OR a lead, never both
ALTER TABLE "AssignedTask" ADD CONSTRAINT "AssignedTask_single_link_check"
  CHECK ("accountId" IS NULL OR "leadId" IS NULL);

-- 3) Indexes
CREATE INDEX "AssignedTask_assigneeId_status_idx" ON "AssignedTask"("assigneeId", "status");
CREATE INDEX "AssignedTask_assigneeId_dueDate_idx" ON "AssignedTask"("assigneeId", "dueDate");
CREATE INDEX "AssignedTask_assignedById_idx" ON "AssignedTask"("assignedById");
CREATE INDEX "AssignedTask_accountId_updatedAt_idx" ON "AssignedTask"("accountId", "updatedAt");
CREATE INDEX "AssignedTask_leadId_updatedAt_idx" ON "AssignedTask"("leadId", "updatedAt");

-- 4) Copy personal to-dos across as self-assigned tasks (same id, same timestamps)
INSERT INTO "AssignedTask"
  ("id", "title", "description", "priority", "status", "dueDate",
   "assigneeId", "assignedById", "createdAt", "updatedAt")
SELECT
  "id", "title", "notes", "priority", "status", "dueDate",
  "userId", "userId", "createdAt", "updatedAt"
FROM "Todo";

-- 5) Todo is gone
DROP TABLE "Todo";
