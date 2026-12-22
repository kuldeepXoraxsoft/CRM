import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ClipboardList, ListChecks, MessageSquare, PhoneCall, Plus, Clock3, CalendarDays, CalendarClock } from "lucide-react";

import { Badge, Button, Spinner } from "../ui";
import useTaskModals from "./useTaskModals";
import TaskBadges from "./TaskBadges";

import { tasksApi } from "../../api/Tasksapi";
import { STATUS_VARIANT, PRIORITY_VARIANT, isFollowUp } from "../../data/Taskdata";
import { toDateInputValue } from "../../utils/formateDate";
import { useToast } from "../../context/toastContext";

const formatDateTime = (value) =>
  new Date(value).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });

function TimelineItem({ task, onOpen }) {
  const kind = task.taskKind;
  const Icon = isFollowUp(task) ? PhoneCall : kind === "todo" ? ListChecks : ClipboardList;
  const comments = task.comments || [];

  const who =
    kind === "todo"
      ? `Created by ${task.assignee?.name || "-"} for themselves`
      : `${task.assignedBy?.name || "-"} assigned to ${task.assignee?.name || "-"}`;

  return (
    <li className="relative flex gap-3 py-4">
      <span className="z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-canvas text-ink-muted">
        <Icon size={16} />
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <TaskBadges task={task} />

          <button
            type="button"
            onClick={() => onOpen(task)}
            className="min-w-0 break-words text-left text-sm font-semibold text-ink hover:text-primary-600"
          >
            {task.title}
          </button>

          <Badge size="sm" variant={STATUS_VARIANT[task.status]} dot>
            {task.status}
          </Badge>
          <Badge size="sm" variant={PRIORITY_VARIANT[task.priority]}>
            {task.priority}
          </Badge>
        </div>

        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted">
          <span className="inline-flex items-center gap-1">
            <Clock3 size={12} /> {formatDateTime(task.createdAt)}
          </span>
          <span>{who}</span>
          {task.dueDate && (
            <span className="inline-flex items-center gap-1">
              <CalendarDays size={12} /> {isFollowUp(task) ? "Follow-up on" : "Due"} {toDateInputValue(task.dueDate)}
            </span>
          )}
          {isFollowUp(task) && task.nextFollowUpDate && (
            <span className="inline-flex items-center gap-1">
              <CalendarClock size={12} /> Next follow-up set to {toDateInputValue(task.nextFollowUpDate)}
            </span>
          )}
        </div>

        {task.description && (
          <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-ink-muted">
            {task.description}
          </p>
        )}

        {/* Updates posted on this task */}
        {comments.length > 0 && (
          <ul className="mt-3 space-y-2 border-l-2 border-border pl-3">
            {comments.map((comment) => (
              <li key={comment.id} className="rounded-md bg-canvas/70 px-3 py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink">
                    {comment.author?.name || "Unknown User"}
                  </span>
                  <span className="text-[11px] text-ink-faint">{formatDateTime(comment.createdAt)}</span>
                </div>
                <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-ink-muted">
                  {comment.text}
                </p>
              </li>
            ))}
          </ul>
        )}

        <button
          type="button"
          onClick={() => onOpen(task)}
          className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-primary-600 hover:underline"
        >
          <MessageSquare size={13} />
          {comments.length > 0 ? "View / add update" : "Add update"}
        </button>
      </div>
    </li>
  );
}

/**
 * Timeline of every task linked to one account or one lead, newest activity
 * first. Todo-type (self-created) and Task-type (assigned) entries are
 * labelled differently; each shows its time and all updates.
 *
 * Pass exactly one of `accountId` / `leadId`. `entityName` pre-fills "Add task".
 */
export default function EntityTaskTimeline({ accountId, leadId, entityName = "" }) {
  const toast = useToast();

  const [tasks, setTasks] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1, hasNextPage: false, hasPreviousPage: false });
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    setPage(1);
  }, [accountId, leadId]);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);

    tasksApi
      .timeline({ accountId, leadId, page })
      .then((result) => {
        if (cancelled) return;
        setTasks(result.data || []);
        setPagination(result.pagination);
      })
      .catch((err) => {
        if (cancelled) return;
        setTasks([]);
        toast.error(err?.response?.data?.message || "Could not load the task timeline.");
      })
      .finally(() => !cancelled && setIsLoading(false));

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId, leadId, page, refreshKey]);

  const reload = useCallback(() => setRefreshKey((key) => key + 1), []);

  const { openCreate, openDetails, modals } = useTaskModals({
    onChanged: reload,
    defaultLink: {
      type: accountId ? "account" : "lead",
      id: accountId || leadId,
      name: entityName,
    },
  });

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-surface">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold text-ink">Task timeline</h2>
          <p className="mt-1 text-xs leading-5 text-ink-muted">
            Todos and tasks linked to this {accountId ? "account" : "lead"}, with every update.
          </p>
        </div>

        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            leftIcon={<PhoneCall size={15} />}
            onClick={() => openCreate("FOLLOW_UP")}
          >
            Add follow-up
          </Button>
          <Button size="sm" leftIcon={<Plus size={15} />} onClick={() => openCreate("TASK")}>
            Add task
          </Button>
        </div>
      </div>

      <div className="px-5">
        {isLoading ? (
          <div className="flex items-center justify-center gap-3 py-10 text-sm text-ink-muted">
            <Spinner /> Loading timeline...
          </div>
        ) : tasks.length === 0 ? (
          <div className="py-10 text-center">
            <ClipboardList size={24} className="mx-auto text-ink-muted" />
            <p className="mt-3 text-sm font-medium text-ink">No tasks yet</p>
            <p className="mt-1 text-xs text-ink-muted">
              Tasks you create for this {accountId ? "account" : "lead"} will show up here.
            </p>
          </div>
        ) : (
          <ol className="divide-y divide-border">
            {tasks.map((task) => (
              <TimelineItem key={task.id} task={task} onOpen={openDetails} />
            ))}
          </ol>
        )}
      </div>

      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3">
          <p className="text-xs text-ink-muted">
            Page {page} of {pagination.totalPages} · {pagination.total} tasks
          </p>

          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={isLoading || !pagination.hasPreviousPage}
              leftIcon={<ArrowLeft size={14} />}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={isLoading || !pagination.hasNextPage}
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {modals}
    </section>
  );
}
