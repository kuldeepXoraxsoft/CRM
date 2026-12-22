import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Building2, CalendarClock, CalendarDays, Flag, Pencil, Repeat, Trash2, User, UserPlus } from "lucide-react";

import { Modal, Button, Select, Badge, Spinner, Textarea, UserSearchSelect } from "../ui";
import TaskBadges from "./TaskBadges";
import CommentsThread from "../Commentsthread";
import ConfirmDialog from "../ConfirmDialog";

import { tasksApi } from "../../api/Tasksapi";
import { STATUS_OPTIONS, PRIORITY_VARIANT, getTaskLink, isFollowUp } from "../../data/Taskdata";
import { toDateInputValue } from "../../utils/formateDate";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/toastContext";

function Info({ icon: Icon, label, children }) {
  return (
    <div className="flex min-w-0 items-center gap-2 text-sm">
      <Icon size={16} className="shrink-0 text-primary-600" />
      <span className="shrink-0 text-ink-muted">{label}</span>
      <strong className="min-w-0 break-words">{children}</strong>
    </div>
  );
}

/**
 * Task details: status, updates (comments), reassignment, edit / delete.
 *
 * `task` is whatever the list gave us (shown immediately); the full task, with
 * every update, is fetched on open. `onChanged()` tells the parent to refresh.
 */
export default function TaskDetailsModal({ isOpen, onClose, task: listTask, onChanged, onEdit }) {
  const { currentUser, can } = useAuth();
  const toast = useToast();

  const [task, setTask] = useState(listTask);
  const [status, setStatus] = useState("Pending");
  const [assigneeId, setAssigneeId] = useState("");
  const [remark, setRemark] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  function sync(next) {
    setTask(next);
    setStatus(next.status);
    setAssigneeId(next.assigneeId);
    setRemark("");
  }

  useEffect(() => {
    if (!isOpen || !listTask) return undefined;

    let cancelled = false;
    sync(listTask);
    setIsLoading(true);

    tasksApi
      .get(listTask.id)
      .then((full) => !cancelled && sync(full))
      .catch(() => !cancelled && toast.error("Could not load the latest task details."))
      .finally(() => !cancelled && setIsLoading(false));

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, listTask?.id]);

  if (!task) return null;

  const isLeader = can("ASSIGN_TASK");
  const isAssignee = task.assigneeId === currentUser?.id;
  const isCreator = task.assignedById === currentUser?.id;

  const canChangeStatus = isLeader || isAssignee;
  const canEdit = isLeader || isCreator;
  const canDelete = isLeader || isCreator;
  const canReassign = can("REASSIGN_TASK");

  const kind = task.taskKind || (task.assigneeId === task.assignedById ? "todo" : "task");
  const link = getTaskLink(task);
  const followUp = isFollowUp(task);

  // Completing a follow-up writes the outcome to the account / lead, so it needs a remark.
  const completingFollowUp = followUp && status === "Completed" && task.status !== "Completed";

  async function handleAddComment(text) {
    try {
      const updated = await tasksApi.addComment(task.id, text);
      setTask(updated);
      onChanged?.();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not add the update.");
    }
  }

  async function handleSave() {
    const patch = {};

    if (completingFollowUp && !remark.trim()) {
      toast.error("Add a remark about this follow-up before completing it.");
      return;
    }

    if (status !== task.status) patch.status = status;
    if (completingFollowUp) patch.remark = remark.trim();
    if (canReassign && assigneeId && assigneeId !== task.assigneeId) patch.assigneeId = assigneeId;

    if (Object.keys(patch).length === 0) {
      onClose();
      return;
    }

    setIsSaving(true);
    try {
      await tasksApi.update(task.id, patch);
      toast.success("Task updated.");
      onChanged?.();
      onClose();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not update the task.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    try {
      await tasksApi.remove(task.id);
      toast.success("Task deleted.");
      setConfirmDelete(false);
      onChanged?.();
      onClose();
    } catch (err) {
      setConfirmDelete(false);
      toast.error(err?.response?.data?.message || "Could not delete the task.");
    }
  }

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title="Task Details"
        size="xl"
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              {canDelete && (
                <Button
                  variant="ghost"
                  leftIcon={<Trash2 size={15} className="text-danger-500" />}
                  onClick={() => setConfirmDelete(true)}
                >
                  Delete
                </Button>
              )}
              {canEdit && (
                <Button variant="outline" leftIcon={<Pencil size={15} />} onClick={() => onEdit?.(task)}>
                  Edit details
                </Button>
              )}
            </div>

            <div className="flex gap-2">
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
              <h3 className="min-w-0 break-words text-lg font-semibold text-ink">{task.title}</h3>
              <TaskBadges task={{ ...task, taskKind: kind }} />
              {isLoading && <Spinner />}
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <Info icon={User} label={kind === "todo" ? "Created By" : "Assigned By"}>
                {task.assignedBy?.name || "-"}
              </Info>

              <Info icon={UserPlus} label="Assigned To">
                {task.assignee?.name || "-"}
              </Info>

              <Info icon={CalendarDays} label={followUp ? "Follow-up Due" : "Due Date"}>
                {toDateInputValue(task.dueDate) || "-"}
              </Info>

              {followUp && (
                <Info icon={CalendarClock} label="Next Follow-up">
                  {toDateInputValue(task.nextFollowUpDate) || "-"}
                </Info>
              )}

              <Info icon={Flag} label="Priority">
                <Badge size="sm" variant={PRIORITY_VARIANT[task.priority]}>
                  {task.priority}
                </Badge>
              </Info>

              <Info icon={Building2} label="Related To">
                {link ? (
                  <>
                    {link.type === "account" ? (
                      <Link className="text-primary-600 hover:underline" to={`/accounts/${link.id}?tab=timeline`}>
                        {link.name}
                      </Link>
                    ) : (
                      link.name
                    )}{" "}
                    <span className="font-normal text-ink-muted">({link.type})</span>
                  </>
                ) : (
                  "General task"
                )}
              </Info>
            </div>
          </div>

          {task.description && (
            <div>
              <h4 className="mb-2 font-semibold text-ink">
                {kind === "todo" ? "Notes" : "Instructions"}
              </h4>
              <div className="rounded-lg border border-border bg-primary-50 p-4">
                <p className="whitespace-pre-wrap break-words text-sm leading-6 text-ink-muted">
                  {task.description}
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Status"
              options={STATUS_OPTIONS}
              value={status}
              disabled={!canChangeStatus}
              onChange={(e) => setStatus(e.target.value)}
            />

            {canReassign && (
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-ink">
                  <Repeat size={14} /> Reassign To
                </label>
                <UserSearchSelect
                  purpose="assignment"
                  value={assigneeId}
                  clearable={false}
                  onChange={(value) => setAssigneeId(value || task.assigneeId)}
                  placeholder="Search employee..."
                />
              </div>
            )}
          </div>

          {completingFollowUp && (
            <div className="rounded-lg border border-warning-500/30 bg-warning-50 p-4">
              <Textarea
                label="What happened in this follow-up?"
                required
                rows={3}
                value={remark}
                placeholder="Outcome, what was discussed, next steps..."
                onChange={(e) => setRemark(e.target.value)}
                helperText={`On saving, the ${task.lead ? "lead's" : "account's"} next follow-up date becomes ${
                  toDateInputValue(task.nextFollowUpDate) || "the date you set"
                } and this remark is added to its follow-up history.`}
              />
            </div>
          )}

          <div>
            <h4 className="mb-2 font-semibold text-ink">Updates</h4>
            <CommentsThread
              comments={task.comments || []}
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
        message={`"${task.title}" and all its updates will be permanently removed. This can't be undone.`}
        confirmLabel="Delete"
      />
    </>
  );
}
