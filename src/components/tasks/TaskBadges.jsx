import { PhoneCall } from "lucide-react";

import { Badge } from "../ui";
import { TASK_KIND_LABEL, TASK_KIND_VARIANT, isFollowUp } from "../../data/Taskdata";

/**
 * "Todo" / "Task" (who created it) plus a "Follow-up" badge when the task is
 * a follow-up. One place so lists, dashboard, timeline and details all match.
 */
export default function TaskBadges({ task, size = "sm" }) {
  return (
    <>
      <Badge size={size} variant={TASK_KIND_VARIANT[task.taskKind]}>
        {TASK_KIND_LABEL[task.taskKind]}
      </Badge>

      {isFollowUp(task) && (
        <Badge size={size} variant="warning">
          <span className="inline-flex items-center gap-1">
            <PhoneCall size={10} /> Follow-up
          </span>
        </Badge>
      )}
    </>
  );
}
