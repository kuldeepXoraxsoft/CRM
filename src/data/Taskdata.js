export const PRIORITY_OPTIONS = [
  { value: "High", label: "High" },
  { value: "Medium", label: "Medium" },
  { value: "Low", label: "Low" },
];

export const STATUS_OPTIONS = [
  { value: "Pending", label: "Pending" },
  { value: "In Progress", label: "In Progress" },
  { value: "Completed", label: "Completed" },
];

export const PRIORITY_VARIANT = { High: "danger", Medium: "warning", Low: "success" };
export const STATUS_VARIANT = { Pending: "warning", "In Progress": "primary", Completed: "success" };

// "todo" = the assignee made it for themselves, "task" = someone else assigned it.
export const TASK_KIND_LABEL = { todo: "Todo", task: "Task" };
export const TASK_KIND_VARIANT = { todo: "neutral", task: "primary" };

/** Account / lead the task belongs to, or null for a general task. */
export function getTaskLink(task) {
  if (task?.account) return { type: "account", id: task.account.id, name: task.account.customerName };
  if (task?.lead) return { type: "lead", id: task.lead.id, name: task.lead.customerName };
  return null;
}

export function isTaskOverdue(task) {
  if (!task?.dueDate || task.status === "Completed") return false;

  const due = String(task.dueDate).slice(0, 10);
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  return due < today;
}

export const TASK_TYPE_OPTIONS = [
  { value: "TASK", label: "Task" },
  { value: "FOLLOW_UP", label: "Follow-up" },
];

export const isFollowUp = (task) => task?.type === "FOLLOW_UP";
