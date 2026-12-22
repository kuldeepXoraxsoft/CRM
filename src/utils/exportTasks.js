import * as XLSX from "xlsx";

// Excel allows 32,767 characters in one cell.
const CELL_LIMIT = 32000;
const TIME_ZONE = "Asia/Kolkata";

const dateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const dateTimeFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

function formatDate(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : dateFormatter.format(date);
}

function formatDateTime(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : dateTimeFormatter.format(date);
}

function clip(text) {
  if (text.length <= CELL_LIMIT) return text;
  return `${text.slice(0, CELL_LIMIT)}\n... (cut off - see the "Updates" sheet for the full history)`;
}

function describeLink(task) {
  if (task.account) return { type: "Account", name: task.account.customerName };
  if (task.lead) return { type: "Lead", name: task.lead.customerName };
  return { type: "General", name: "" };
}

function sheetFromRows(rows, widths) {
  const sheet = XLSX.utils.json_to_sheet(rows);
  sheet["!cols"] = widths.map((wch) => ({ wch }));
  return sheet;
}

/**
 * Builds the workbook for the task export.
 *   Sheet "Tasks"   - one row per task, with the whole update history in one cell.
 *   Sheet "Updates" - one row per update (comment), so it can be filtered / pivoted.
 * `tasks` is the `data` array returned by GET /tasks/export (comments oldest first).
 */
export function buildTaskWorkbook(tasks = []) {
  const taskRows = [];
  const updateRows = [];

  tasks.forEach((task, index) => {
    const comments = task.comments || [];
    const link = describeLink(task);

    const history = comments
      .map((c) => `[${formatDateTime(c.createdAt)}] ${c.author?.name || "Unknown"}: ${c.text}`)
      .join("\n\n");

    taskRows.push({
      "#": index + 1,
      Title: task.title || "",
      Description: task.description || "",
      Type: task.type === "FOLLOW_UP" ? "Follow-up" : "Task",
      "Related To": link.type,
      "Related Name": link.name,
      "Created / Assigned By": task.assignedBy?.name || "",
      "Assigned To": task.assignee?.name || "",
      Priority: task.priority || "",
      Status: task.status || "",
      "Due Date": formatDate(task.dueDate),
      "Next Follow-up Date": task.type === "FOLLOW_UP" ? formatDate(task.nextFollowUpDate) : "",
      "Created At": formatDateTime(task.createdAt),
      "Last Updated": formatDateTime(task.updatedAt),
      "Total Updates": comments.length,
      "Latest Update": comments.length ? comments[comments.length - 1].text : "",
      "All Updates": clip(history),
      "Task ID": task.id,
    });

    comments.forEach((c, i) => {
      updateRows.push({
        "Task #": index + 1,
        "Task Title": task.title || "",
        "Task Status": task.status || "",
        "Assigned To": task.assignee?.name || "",
        "Update #": i + 1,
        "Updated By": c.author?.name || "",
        "Date & Time": formatDateTime(c.createdAt),
        Update: clip(c.text || ""),
        "Task ID": task.id,
      });
    });
  });

  const workbook = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(
    workbook,
    sheetFromRows(taskRows, [5, 32, 40, 10, 11, 26, 22, 22, 10, 12, 12, 16, 20, 20, 8, 40, 70, 28]),
    "Tasks",
  );

  XLSX.utils.book_append_sheet(
    workbook,
    sheetFromRows(updateRows, [7, 32, 12, 22, 9, 22, 20, 70, 28]),
    "Updates",
  );

  return workbook;
}

export function downloadTaskWorkbook(tasks, fileName) {
  XLSX.writeFile(buildTaskWorkbook(tasks), fileName);
}