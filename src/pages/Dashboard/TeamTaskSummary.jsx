import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Users } from "lucide-react";

import { Spinner } from "../../components/ui";
import { tasksApi } from "../../api/Tasksapi";

const COLUMNS = [
  { key: "total", label: "Total" },
  { key: "assignedByOthers", label: "Assigned" },
  { key: "createdBySelf", label: "Self-created" },
  { key: "pending", label: "Pending" },
  { key: "inProgress", label: "In progress" },
  { key: "completed", label: "Completed" },
  { key: "dueToday", label: "Due today", tone: "warning" },
  { key: "overdue", label: "Overdue", tone: "danger" },
];

const TONE = { warning: "text-warning-600", danger: "text-danger-600" };

function Cell({ value, tone }) {
  const highlighted = tone && value > 0;

  return (
    <td className={`px-3 py-2.5 text-center text-sm tabular-nums ${highlighted ? `font-semibold ${TONE[tone]}` : "text-ink-muted"}`}>
      {value}
    </td>
  );
}

/**
 * Manager / admin dashboard widget: for every employee in scope, how many tasks
 * were assigned to them, how many they created themselves, and what is still
 * open today. A row opens the Team Tasks tab filtered to that employee.
 *
 * `refreshKey` - change it to refetch (e.g. after a task is edited elsewhere).
 */
export default function TeamTaskSummary({ refreshKey = 0 }) {
  const navigate = useNavigate();

  const [summary, setSummary] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;

    tasksApi
      .summary()
      .then((result) => !cancelled && (setSummary(result), setFailed(false)))
      .catch(() => !cancelled && setFailed(true))
      .finally(() => !cancelled && setIsLoading(false));

    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  function openEmployee(userId, extra = "") {
    navigate(`/tasks?tab=team&assigneeId=${userId}${extra}`);
  }

  return (
    <div className="min-w-0 overflow-hidden rounded-lg border border-border bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-4">
        <div className="flex items-center gap-2">
          <Users size={17} className="shrink-0 text-primary-600" />
          <h2 className="font-semibold text-ink">Team Tasks Overview</h2>
        </div>

        {summary && (
          <p className="text-xs text-ink-muted">
            <span className="font-medium text-warning-600">{summary.totals.dueToday}</span> due today ·{" "}
            <span className="font-medium text-danger-600">{summary.totals.overdue}</span> overdue ({summary.date})
          </p>
        )}
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center gap-3 px-5 py-8 text-sm text-ink-muted">
          <Spinner /> Loading team tasks...
        </div>
      ) : failed || !summary ? (
        <p className="px-5 py-8 text-center text-sm text-ink-muted">Couldn&apos;t load the team summary.</p>
      ) : summary.employees.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-ink-muted">No employees to show yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead>
              <tr className="border-b border-border bg-canvas/60 text-xs uppercase tracking-wide text-ink-muted">
                <th className="px-5 py-2.5 font-medium">Employee</th>
                {COLUMNS.map((column) => (
                  <th key={column.key} className="px-3 py-2.5 text-center font-medium">
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {summary.employees.map((employee) => (
                <tr
                  key={employee.userId}
                  onClick={() => openEmployee(employee.userId)}
                  className="cursor-pointer border-b border-border last:border-b-0 hover:bg-canvas/60"
                >
                  <td className="px-5 py-2.5">
                    <p className="text-sm font-medium text-ink">{employee.name}</p>
                    <p className="text-xs capitalize text-ink-faint">{employee.role}</p>
                  </td>
                  {COLUMNS.map((column) => (
                    <Cell key={column.key} value={employee[column.key]} tone={column.tone} />
                  ))}
                </tr>
              ))}
            </tbody>

            <tfoot>
              <tr className="border-t border-border bg-canvas/60 font-semibold">
                <td className="px-5 py-2.5 text-sm text-ink">All</td>
                {COLUMNS.map((column) => (
                  <Cell key={column.key} value={summary.totals[column.key]} tone={column.tone} />
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
