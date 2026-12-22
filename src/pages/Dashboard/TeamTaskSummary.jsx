import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronDown, ExternalLink, Users } from "lucide-react";

import { Button, Spinner } from "../../components/ui";
import { tasksApi } from "../../api/Tasksapi";

// Shown only after a row is opened.
const DETAILS = [
  { key: "assignedByOthers", label: "Assigned to them" },
  { key: "createdBySelf", label: "Created by them" },
  { key: "pending", label: "Pending" },
  { key: "inProgress", label: "In progress" },
  { key: "completed", label: "Completed" },
  { key: "followUps", label: "Open follow-ups" },
  { key: "dueToday", label: "Due today", tone: "warning" },
  { key: "overdue", label: "Overdue", tone: "danger" },
];

const TONE = { warning: "text-warning-600", danger: "text-danger-600" };

function DetailGrid({ data }) {
  return (
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {DETAILS.map(({ key, label, tone }) => (
        <div key={key} className="rounded-md border border-border bg-surface px-3 py-2">
          <dt className="text-[12px] text-ink-muted">{label}</dt>
          <dd className={`mt-0.5 text-base font-semibold tabular-nums ${data[key] > 0 && tone ? TONE[tone] : "text-ink"}`}>
            {data[key]}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Compact manager / admin widget: one line per employee with only Total and
 * Pending. Opening a row reveals that employee's full breakdown (assigned vs
 * self-created, status split, follow-ups, due today, overdue) and a shortcut
 * to their tasks.
 *
 * `refreshKey` - change it to refetch (e.g. after a task is edited elsewhere).
 */
export default function TeamTaskSummary({ refreshKey = 0 }) {
  const navigate = useNavigate();

  const [summary, setSummary] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [openId, setOpenId] = useState(null);

  useEffect(() => {
    let cancelled = false;

    tasksApi
      .summary()
      .then((result) => {
        if (cancelled) return;
        setSummary(result);
        setFailed(false);
      })
      .catch(() => !cancelled && setFailed(true))
      .finally(() => !cancelled && setIsLoading(false));

    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const toggle = (id) => setOpenId((current) => (current === id ? null : id));

  return (
    <div className="min-w-0 overflow-hidden rounded-lg border border-border bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3">
        <div className="flex items-center gap-2">
          <Users size={17} className="shrink-0 text-primary-600" />
          <h2 className="font-semibold text-ink">Team Tasks</h2>
        </div>

        {summary && (
          <button
            type="button"
            onClick={() => toggle("all")}
            className="text-xs text-ink-muted hover:text-ink"
          >
            <span className="font-medium text-warning-600">{summary.totals.dueToday}</span> due today ·{" "}
            <span className="font-medium text-danger-600">{summary.totals.overdue}</span> overdue
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center gap-3 px-5 py-6 text-sm text-ink-muted">
          <Spinner /> Loading...
        </div>
      ) : failed || !summary ? (
        <p className="px-5 py-6 text-center text-sm text-ink-muted">Couldn&apos;t load the team summary.</p>
      ) : summary.employees.length === 0 ? (
        <p className="px-5 py-6 text-center text-sm text-ink-muted">No employees to show yet.</p>
      ) : (
        <ul className="max-h-[320px] divide-y divide-border overflow-y-auto">
          {summary.employees.map((employee) => {
            const isOpen = openId === employee.userId;

            return (
              <li key={employee.userId}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => toggle(employee.userId)}
                  className="flex w-full items-center gap-3 px-5 py-2.5 text-left hover:bg-canvas/60"
                >
                  <ChevronDown
                    size={15}
                    className={`shrink-0 text-ink-faint transition-transform ${isOpen ? "" : "-rotate-90"}`}
                  />

                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">{employee.name}</span>
                    <span className="block text-xs capitalize text-ink-faint">{employee.role}</span>
                  </span>

                  <span className="w-16 text-center">
                    <span className="block text-[12px] text-ink-muted">Total</span>
                    <span className="text-sm font-semibold tabular-nums text-ink">{employee.total}</span>
                  </span>

                  <span className="w-16 text-center">
                    <span className="block text-[12px] text-ink-muted">Pending</span>
                    <span className={`text-sm font-semibold tabular-nums ${employee.open > 0 ? "text-warning-600" : "text-ink"}`}>
                      {employee.open}
                    </span>
                  </span>
                </button>

                {isOpen && (
                  <div className="space-y-3 bg-canvas/50 px-5 pb-4 pt-1">
                    <DetailGrid data={employee} />

                    <Button
                      size="sm"
                      variant="outline"
                      leftIcon={<ExternalLink size={14} />}
                      onClick={() => navigate(`/tasks?tab=team&assigneeId=${employee.userId}`)}
                    >
                      View {employee.name.split(" ")[0]}&apos;s tasks
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
