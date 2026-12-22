-- The next follow-up date is now asked when a follow-up is COMPLETED, not when
-- it is created, so it can legitimately be empty on an open follow-up.
ALTER TABLE "AssignedTask" DROP CONSTRAINT IF EXISTS "AssignedTask_followup_date_check";
