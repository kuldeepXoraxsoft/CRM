import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  User,
  CalendarDays,
  Flag,
  Repeat,
  Building2,
  UserPlus,
  Clock3,
  Pencil,
  Trash2,
} from "lucide-react";

import { Modal, Button, Select, Badge, UserSearchSelect } from "../ui";
import ConfirmDialog from "../ConfirmDialog";
import CommentsThread from "../Commentsthread";

import { tasksApi } from "../../api/Tasksapi";
import {
  STATUS_OPTIONS,
  PRIORITY_VARIANT,
  STATUS_VARIANT,
} from "../../data/Taskdata";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/toastContext";
import {
  TaskKindBadge,
  getTaskKind,
  getTaskLink,
  isTaskOverdue,
  formatDateOnly,
  formatDateTime,
} from "./taskUtils";

/** Employees may only edit/delete what they made for themselves. */
export function canManageTask(task, user) {
  if (!task || !user) return false;
  if (user.role === "employee") {
    return task.assignedById === user.id && task.assigneeId === user.id;
  }
  return true;
}

function Meta({ icon: Icon, label, children }) {
  return (
    <div className="flex min-w-0 items-center gap-2 text-sm">
      <Icon size={16} className="shrink-0 text-primary-600" />
      <span className="shrink-0 text-ink-muted">{label}</span>
      <span className="min-w-0 break-words font-semibold text-ink">{children}</span>
    </div>
  );
}

/**
 * Full view of one task: details, status, reassignment and the updates
 * (comments) thread. The manager and the employee both write into the same
 * thread.
 *
 * Props:
 *  - onChanged(task): after status / reassignment / a new update
 *  - onEdit(task):    "Edit" pressed (parent opens TaskFormModal)
 *  - onDeleted(task): after the task was deleted
 */
export default function TaskDetailsModal({
  isOpen,
  onClose,
  task,
  onChanged,
  onEdit,
  onDeleted,
}) {
  const { currentUser, can } = useAuth();
  const { success, error: toastError } = useToast();

  const [current, setCurrent] = useState(task);
  const [status, setStatus] = useState("Pending");
  const [assigneeId, setAssigneeId] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!task) return;
    setCurrent(task);
    setStatus(task.status);
    setAssigneeId(task.assigneeId || "");
  }, [task]);

  if (!current) return null;

  const kind = getTaskKind(current);
  const link = getTaskLink(current);
  const overdue = isTaskOverdue(current);
  const manageable = canManageTask(current, currentUser);
  const canReassign = can("REASSIGN_TASK");

  async function handleAddComment(text) {
    try {
      const updated = await tasksApi.addComment(current.id, text);
      setCurrent(updated);
      onChanged?.(updated);
    } catch (err) {
      toastError(err?.response?.data?.message || "Could not add the update.");
    }
  }

  async function handleSave() {
    setIsSaving(true);

    try {
      let latest = current;

      if (status !== current.status) {
        latest = await tasksApi.updateStatus(current.id, status);
      }

      if (canReassign && assigneeId && assigneeId !== current.assigneeId) {
        latest = await tasksApi.reassign(current.id, assigneeId);
      }

      setCurrent(latest);
      onChanged?.(latest);
      success("Task saved.");
      onClose();
    } catch (err) {
      toastError(err?.response?.data?.message || "Could not save the task.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    try {
      await tasksApi.remove(current.id);
      setConfirmDelete(false);
      onDeleted?.(current);
      success("Task deleted.");
      onClose();
    } catch (err) {
      setConfirmDelete(false);
      toastError(err?.response?.data?.message || "Could not delete the task.");
    }
  }

  const notesTitle = kind === "todo" ? "Notes" : "Manager Instructions";

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title="Task Details"
        size="lg"
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {manageable && (
                <>
                  <Button
                    variant="ghost"
                    leftIcon={<Trash2 size={15} className="text-danger-500" />}
                    onClick={() => setConfirmDelete(true)}
                  >
                    Delete
                  </Button>
                  <Button
                    variant="outline"
                    leftIcon={<Pencil size={15} />}
                    onClick={() => onEdit?.(current)}
                  >
                    Edit
                  </Button>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={onClose}>
                Close
              </Button>
              <Button onClick={handleSave} disabled={isSaving}>
                {isSaving ? "Saving..." : "Save"}
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-6">
          <div className="rounded-lg border border-border bg-canvas p-5">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="min-w-0 break-words text-lg font-semibold text-ink">
                {current.title}
              </h3>
              <TaskKindBadge task={current} size="md" />
              <Badge variant={STATUS_VARIANT[current.status] || "neutral"} dot>
                {current.status}
              </Badge>
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <Meta icon={User} label={kind === "todo" ? "Created By" : "Assigned By"}>
                {current.assignedBy?.name || "-"}
              </Meta>

              <Meta icon={User} label="Assigned To">
                {current.assignee?.name || "Unassigned"}
              </Meta>

              <Meta icon={CalendarDays} label="Due Date">
                <span className={overdue ? "text-danger-600" : ""}>
                  {formatDateOnly(current.dueDate)}
                  {overdue && " (Overdue)"}
                </span>
              </Meta>

              <Meta icon={Flag} label="Priority">
                <Badge variant={PRIORITY_VARIANT[current.priority] || "neutral"}>
                  {current.priority}
                </Badge>
              </Meta>

              <Meta icon={Clock3} label="Created">
                {formatDateTime(current.createdAt)}
              </Meta>

              {current.completedAt && (
                <Meta icon={Clock3} label="Completed">
                  {formatDateTime(current.completedAt)}
                </Meta>
              )}

              <Meta icon={Building2} label="Related To">
                {link ? (
                  link.type === "account" ? (
                    <Link
                      to={`/accounts/${link.id}?tab=tasks`}
                      className="text-primary-600 hover:underline"
                      onClick={onClose}
                    >
                      {link.name} <span className="text-ink-muted">(Account)</span>
                    </Link>
                  ) : (
                    <span>
                      {link.name} <span className="text-ink-muted">(Lead)</span>
                    </span>
                  )
                ) : (
                  <span className="text-ink-muted">General task</span>
                )}
              </Meta>
            </div>
          </div>

          {current.managerNotes && (
            <div>
              <h4 className="mb-2 font-semibold text-ink">{notesTitle}</h4>
              <div className="rounded-lg border border-border bg-primary-50 p-4">
                <p className="whitespace-pre-wrap break-words text-sm leading-6 text-ink-muted">
                  {current.managerNotes}
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Task Status"
              options={STATUS_OPTIONS}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            />

            {canReassign && (
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-ink">
                  <Repeat size={14} /> Reassign To
                </label>
                <UserSearchSelect
                  label=""
                  purpose="assignment"
                  value={assigneeId}
                  onChange={setAssigneeId}
                  placeholder="Search employee..."
                />
              </div>
            )}
          </div>

          <div>
            <h4 className="mb-2 flex items-center gap-2 font-semibold text-ink">
              <UserPlus size={15} className="text-primary-600" />
              Updates
              <span className="text-xs font-normal text-ink-faint">
                (visible to the employee and their manager)
              </span>
            </h4>
            <CommentsThread
              comments={current.comments || []}
              currentUserName={currentUser?.name}
              onAddComment={handleAddComment}
            />
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={handleDelete}
        variant="danger"
        title="Delete this task?"
        message={`"${current.title}" and all of its updates will be permanently removed. This can't be undone.`}
        confirmLabel="Delete"
      />
    </>
  );
}