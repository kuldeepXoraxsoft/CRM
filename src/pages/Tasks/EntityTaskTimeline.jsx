import { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  CircleDot,
  Circle,
  ClipboardList,
  MessageSquare,
  Plus,
  Send,
  CalendarDays,
} from "lucide-react";

import { Button, Badge, Spinner } from "../ui";
import TaskFormModal from "./TaskFormModal";
import TaskDetailsModal from "./TaskDetailsModal";

import { tasksApi } from "../../api/Tasksapi";
import { useToast } from "../../context/toastContext";
import { PRIORITY_VARIANT, STATUS_VARIANT } from "../../data/Taskdata";
import {
  TaskKindBadge,
  getTaskKind,
  isTaskOverdue,
  formatDateOnly,
  formatDateTime,
} from "./taskUtils";

const PAGE_SIZE = 10;

function StatusDot({ status }) {
  if (status === "Completed") {
    return <CheckCircle2 size={16} className="text-success-500" />;
  }
  if (status === "In Progress") {
    return <CircleDot size={16} className="text-primary-500" />;
  }
  return <Circle size={16} className="text-warning-500" />;
}

/** One quick "write an update" box under a task. */
function QuickUpdate({ onSubmit }) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);

  async function submit() {
    const value = text.trim();
    if (!value || sending) return;

    setSending(true);
    try {
      await onSubmit(value);
      setText("");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mt-3 flex items-center gap-2">
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            submit();
          }
        }}
        placeholder="Write an update..."
        className="h-8 min-w-0 flex-1 rounded-md border border-border bg-surface px-3 text-sm text-ink outline-none focus:border-primary-500"
      />
      <Button size="sm" onClick={submit} disabled={sending || !text.trim()} title="Add update">
        <Send size={14} />
      </Button>
    </div>
  );
}

function TimelineTask({ task, isLast, onOpen, onAddUpdate }) {
  const overdue = isTaskOverdue(task);
  const isTodo = getTaskKind(task) === "todo";
  const comments = task.comments || [];

  return (
    <li className="relative flex gap-4 pb-6 last:pb-0">
      {/* vertical line + status dot */}
      <div className="flex flex-col items-center">
        <span className="z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-surface">
          <StatusDot status={task.status} />
        </span>
        {!isLast && <span className="mt-1 w-px flex-1 bg-border" />}
      </div>

      <div className="min-w-0 flex-1 rounded-lg border border-border bg-canvas/60 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <TaskKindBadge task={task} />
          <button
            type="button"
            onClick={() => onOpen(task)}
            className="min-w-0 break-words text-left text-sm font-semibold text-ink hover:text-primary-600"
          >
            {task.title}
          </button>
          <Badge size="sm" variant={STATUS_VARIANT[task.status] || "neutral"} dot>
            {task.status}
          </Badge>
          {task.priority && (
            <Badge size="sm" variant={PRIORITY_VARIANT[task.priority] || "neutral"}>
              {task.priority}
            </Badge>
          )}
        </div>

        <p className="mt-1.5 text-xs text-ink-muted">
          {isTodo ? (
            <>
              <span className="font-medium text-ink">{task.assignee?.name}</span> added this for themselves
            </>
          ) : (
            <>
              Assigned by <span className="font-medium text-ink">{task.assignedBy?.name}</span> to{" "}
              <span className="font-medium text-ink">{task.assignee?.name}</span>
            </>
          )}
          {" · "}
          {formatDateTime(task.createdAt)}
        </p>

        {task.dueDate && (
          <p
            className={`mt-1 flex items-center gap-1 text-xs ${
              overdue ? "font-semibold text-danger-600" : "text-ink-muted"
            }`}
          >
            <CalendarDays size={12} />
            Due {formatDateOnly(task.dueDate)}
            {overdue && " (Overdue)"}
          </p>
        )}

        {task.managerNotes && (
          <p className="mt-2 whitespace-pre-wrap break-words text-xs text-ink-muted">
            {task.managerNotes}
          </p>
        )}

        {/* Updates (comments) */}
        {comments.length > 0 && (
          <ul className="mt-3 space-y-2 border-l-2 border-border pl-3">
            {comments.map((comment) => (
              <li key={comment.id} className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-ink-faint">
                  <MessageSquare size={11} />
                  <span className="font-semibold text-ink">
                    {comment.author?.name || "Unknown User"}
                  </span>
                  <span>{formatDateTime(comment.createdAt)}</span>
                </div>
                <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-ink-muted">
                  {comment.text}
                </p>
              </li>
            ))}
          </ul>
        )}

        <QuickUpdate onSubmit={(text) => onAddUpdate(task, text)} />
      </div>
    </li>
  );
}

/**
 * Account / lead timeline of everything that was done about it.
 *
 * Every task linked to the record is listed newest first, labelled "Todo"
 * (the employee added it for themselves) or "Task" (a manager assigned it),
 * with all of its updates and timestamps underneath.
 *
 * Props:
 *  - entityType: "account" | "lead"
 *  - entityId, entityName
 */
export default function EntityTaskTimeline({ entityType, entityId, entityName }) {
  const { error: toastError } = useToast();
  const toastRef = useRef(toastError);
  toastRef.current = toastError;

  const [tasks, setTasks] = useState([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, hasNextPage: false });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [selected, setSelected] = useState(null);

  const filterKey = entityType === "lead" ? "leadId" : "accountId";

  const load = useCallback(
    async (targetPage, { append = false } = {}) => {
      if (append) setLoadingMore(true);
      else setLoading(true);

      try {
        const result = await tasksApi.list({
          page: targetPage,
          limit: PAGE_SIZE,
          [filterKey]: entityId,
        });

        setTasks((previous) =>
          append ? [...previous, ...(result.data || [])] : result.data || [],
        );
        setPagination(result.pagination || { total: 0, hasNextPage: false });
        setPage(targetPage);
      } catch (err) {
        toastRef.current(err?.response?.data?.message || "Failed to load tasks.");
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [entityId, filterKey],
  );

  useEffect(() => {
    load(1);
  }, [load]);

  function replaceTask(updated) {
    setTasks((previous) =>
      previous.map((task) => (task.id === updated.id ? { ...task, ...updated } : task)),
    );
    setSelected((current) => (current?.id === updated.id ? updated : current));
  }

  async function handleAddUpdate(task, text) {
    try {
      const updated = await tasksApi.addComment(task.id, text);
      replaceTask(updated);
    } catch (err) {
      toastRef.current(err?.response?.data?.message || "Could not add the update.");
      throw err;
    }
  }

  function openCreate() {
    setEditing(null);
    setFormOpen(true);
  }

  function openEdit(task) {
    setSelected(null);
    setEditing(task);
    setFormOpen(true);
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
            <ClipboardList size={16} className="text-ink-muted" />
            Tasks &amp; updates
          </h2>
          <p className="mt-1 text-xs text-ink-muted">
            Everything the team did for this {entityType}, newest first.
          </p>
        </div>

        <Button size="sm" leftIcon={<Plus size={16} />} onClick={openCreate}>
          Add task
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-3 py-10 text-sm text-ink-muted">
          <Spinner />
          Loading tasks...
        </div>
      ) : tasks.length === 0 ? (
        <div className="py-10 text-center">
          <ClipboardList size={24} className="mx-auto text-ink-muted" />
          <p className="mt-3 text-sm font-medium text-ink">No tasks yet</p>
          <p className="mt-1 text-xs text-ink-muted">
            Tasks linked to this {entityType} and their updates will appear here.
          </p>
        </div>
      ) : (
        <>
          <ol>
            {tasks.map((task, index) => (
              <TimelineTask
                key={task.id}
                task={task}
                isLast={index === tasks.length - 1}
                onOpen={setSelected}
                onAddUpdate={handleAddUpdate}
              />
            ))}
          </ol>

          {pagination.hasNextPage && (
            <div className="mt-4 flex justify-center">
              <Button
                variant="outline"
                size="sm"
                disabled={loadingMore}
                onClick={() => load(page + 1, { append: true })}
              >
                {loadingMore ? "Loading..." : "Load older tasks"}
              </Button>
            </div>
          )}
        </>
      )}

      <TaskFormModal
        isOpen={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        task={editing}
        defaultLink={{ type: entityType, id: entityId, name: entityName }}
        lockLink
        onSaved={() => load(1)}
      />

      <TaskDetailsModal
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
        task={selected}
        onChanged={replaceTask}
        onEdit={openEdit}
        onDeleted={() => load(1)}
      />
    </div>
  );
}