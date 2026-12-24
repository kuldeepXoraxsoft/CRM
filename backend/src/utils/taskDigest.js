import { getTodayBounds } from "./dateRange.js";

/**
 * Pure helpers for the manager task digest (no database access, so they are
 * easy to test). The job loads the data; these decide what goes in the email.
 */

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DONE = "Completed";

export const MAX_ROWS_PER_EMPLOYEE = 25;
const DESCRIPTION_LIMIT = 160;

/**
 * Day boundaries for "today" in IST.
 *  - dueBefore:      due dates are stored as UTC-midnight dates; anything
 *                    earlier than today's date is overdue.
 *  - completedFrom/To: real instants bracketing the IST calendar day, used for
 *                    "completed today".
 */
export function getDigestWindow(now = new Date()) {
  const { date, start, end } = getTodayBounds(now);

  return {
    dateKey: date,
    dueBefore: start,
    completedFrom: new Date(start.getTime() - IST_OFFSET_MS),
    completedTo: new Date(end.getTime() - IST_OFFSET_MS),
  };
}

const formatDay = (value, timeZone) =>
  value
    ? new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone }).format(
        new Date(value),
      )
    : "—";

// Due dates are date-only (UTC midnight); creation is a real moment (show the IST day).
export const formatDueDate = (value) => formatDay(value, "UTC");
export const formatCreatedDate = (value) => formatDay(value, "Asia/Kolkata");

function clip(text, limit) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  return clean.length > limit ? `${clean.slice(0, limit - 1)}…` : clean;
}

function relatedLabel(task) {
  if (task.account?.customerName) return task.account.customerName;
  if (task.lead?.customerName) return `${task.lead.customerName} (lead)`;
  return "—";
}

function classify(task, window) {
  if (task.status === DONE) return "completed";
  if (task.dueDate && task.dueDate < window.dueBefore) return "overdue";
  return "pending";
}

const ORDER = { overdue: 0, pending: 1, completed: 2 };
const LABEL = { overdue: "Overdue", pending: "Pending", completed: "Completed" };

function toRow(task, bucket) {
  const label = bucket === "pending" && task.status === "In Progress" ? "In Progress" : LABEL[bucket];

  return {
    bucket,
    status: label,
    isFollowUp: task.type === "FOLLOW_UP",
    title: task.title,
    description: clip(task.description, DESCRIPTION_LIMIT),
    related: relatedLabel(task),
    dueDate: formatDueDate(task.dueDate),
    createdDate: formatCreatedDate(task.createdAt),
  };
}

/**
 * @param employees  [{ id, name }] - the manager's direct reports
 * @param tasks      tasks assigned to them that are open, or were completed today
 *                   (each with: assigneeId, status, type, title, description,
 *                   dueDate, createdAt, completedAt, account?, lead?)
 *
 * Counting rules (stated in the email footer too):
 *   completed = finished today · overdue = open and past its due date
 *   pending   = open and not yet overdue (includes "In Progress")
 */
export function buildTeamDigest(employees, tasks, window) {
  const byEmployee = new Map(employees.map((employee) => [employee.id, []]));

  for (const task of tasks) {
    if (!byEmployee.has(task.assigneeId)) continue;

    const bucket = classify(task, window);

    // a completed task only counts when it was finished today
    if (bucket === "completed" && !(task.completedAt >= window.completedFrom && task.completedAt < window.completedTo)) {
      continue;
    }

    byEmployee.get(task.assigneeId).push({ task, bucket });
  }

  const totals = { completed: 0, pending: 0, overdue: 0 };

  const rows = employees.map((employee) => {
    const entries = byEmployee.get(employee.id);
    const counts = { completed: 0, pending: 0, overdue: 0 };

    entries.forEach(({ bucket }) => {
      counts[bucket] += 1;
      totals[bucket] += 1;
    });

    const sorted = [...entries].sort((a, b) => ORDER[a.bucket] - ORDER[b.bucket]); // stable: due-date order kept inside a bucket
    const visible = sorted.slice(0, MAX_ROWS_PER_EMPLOYEE).map(({ task, bucket }) => toRow(task, bucket));

    return {
      id: employee.id,
      name: employee.name,
      ...counts,
      tasks: visible,
      hiddenCount: Math.max(0, sorted.length - visible.length),
    };
  });

  return {
    totals,
    employees: rows,
    // nothing to report: no one completed, has pending or overdue work
    isEmpty: totals.completed + totals.pending + totals.overdue === 0,
  };
}

/** Plain-text twin of the HTML email (clients that don't render HTML). */
export function digestToText({ managerName, dateLabel, digest }) {
  const lines = [`Hi ${managerName || "there"},`, "", `Team task summary for ${dateLabel}`];

  for (const employee of digest.employees) {
    if (employee.tasks.length === 0) continue;

    lines.push("", employee.name);

    for (const task of employee.tasks) {
      lines.push(`  - [${task.status}] ${task.title} | ${task.related} | created ${task.createdDate}`);
    }

    if (employee.hiddenCount > 0) lines.push(`  ...and ${employee.hiddenCount} more`);
  }

  return lines.join("\n");
}