import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Trash2 } from "lucide-react";

import { Modal, Button, Input, Select, Textarea, Spinner, UserSearchSelect } from "../ui";
import DateSelector from "../ui/DateSelector";
import CommentsThread from "../Commentsthread";
import ConfirmDialog from "../ConfirmDialog";
import RelatedEntitySelect from "./RelatedEntitySelect";
import TaskBadges from "./TaskBadges";

import { tasksApi } from "../../api/Tasksapi";
import { PRIORITY_OPTIONS, STATUS_OPTIONS, TASK_TYPE_OPTIONS, getTaskLink, isFollowUp } from "../../data/Taskdata";
import { toDateInputValue } from "../../utils/formateDate";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/toastContext";

const NO_LINK = { type: "none", id: "", name: "" };

function buildForm(task, defaultLink, currentUserId, initialType) {
  if (task) {
    return {
      type: task.type || "TASK",
      title: task.title || "",
      description: task.description || "",
      priority: task.priority || "Medium",
      dueDate: toDateInputValue(task.dueDate),
      assigneeId: task.assigneeId,
      link: getTaskLink(task) || NO_LINK,
      status: task.status,
      remark: "",
      nextFollowUpDate: "",
    };
  }

  return {
    type: initialType,
    title: "",
    description: "",
    priority: "Medium",
    dueDate: "",
    assigneeId: currentUserId,
    link: defaultLink || NO_LINK,
    status: "Pending",
    remark: "",
    nextFollowUpDate: "",
  };
}

const pad = (n) => String(n).padStart(2, "0");

// "YYYY-MM-DD" for today + n days (browser-local calendar date)
function inDays(n) {
  const date = new Date();
  date.setDate(date.getDate() + n);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const NEXT_DATE_SHORTCUTS = [
  { label: "+3 days", days: 3 },
  { label: "+1 week", days: 7 },
  { label: "+2 weeks", days: 14 },
  { label: "+1 month", days: 30 },
];

const sameLink = (a, b) => a.type === b.type && a.id === b.id;

function ReadOnlyRow({ label, children }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-ink-muted">{label}</p>
      <div className="mt-0.5 break-words text-sm font-medium text-ink">{children}</div>
    </div>
  );
}

/**
 * The one task modal - create, view, edit, update status, reassign, comment,
 * delete. What a person can change depends on their role:
 *
 *   creator / manager / admin  -> every field
 *   assignee (not the creator) -> status + updates only; details are read-only
 *
 * One Save sends only what actually changed.
 *
 * Props: task (null = create) · defaultLink ({ type, id, name }) · initialType
 * ("TASK" | "FOLLOW_UP") · onChanged() runs after any save / comment / delete.
 */
export default function TaskModal({
  isOpen,
  onClose,
  task: listTask = null,
  defaultLink = null,
  initialType = "TASK",
  onChanged,
}) {
  const { currentUser, can } = useAuth();
  const toast = useToast();

  const isEdit = Boolean(listTask);

  // The list row is shown immediately; the fully loaded task (with every update)
  // replaces it once fetched. Derived - never null while a task is open.
  const [fullTask, setFullTask] = useState(null);
  const task = fullTask && fullTask.id === listTask?.id ? fullTask : listTask;

  const [form, setForm] = useState(() => buildForm(listTask, defaultLink, currentUser?.id, initialType));
  const [errors, setErrors] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // (Re)open: reset the form, and in edit mode pull the full task (all updates).
  useEffect(() => {
    if (!isOpen) return undefined;

    let cancelled = false;

    setFullTask(null);
    setForm(buildForm(listTask, defaultLink, currentUser?.id, initialType));
    setErrors({});

    if (listTask) {
      setIsLoading(true);
      tasksApi
        .get(listTask.id)
        .then((full) => {
          if (cancelled) return;
          setFullTask(full);
          setForm(buildForm(full, defaultLink, currentUser?.id, initialType));
        })
        .catch(() => !cancelled && toast.error("Could not load the latest task details."))
        .finally(() => !cancelled && setIsLoading(false));
    }

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, listTask?.id]);

  const isLeader = can("ASSIGN_TASK");
  const isAssignee = isEdit && task?.assigneeId === currentUser?.id;
  const isCreator = isEdit && task?.assignedById === currentUser?.id;

  const canEditDetails = !isEdit || isLeader || isCreator;
  const canChangeStatus = isEdit && (isLeader || isAssignee);
  const canReassign = isEdit && can("REASSIGN_TASK");
  const canDelete = isEdit && (isLeader || isCreator);

  const followUp = isEdit ? isFollowUp(task) : form.type === "FOLLOW_UP";
  const completingFollowUp =
    isEdit && followUp && form.status === "Completed" && task?.status !== "Completed";

  function update(field, value) {
    setForm((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => ({ ...previous, [field]: undefined }));
  }

  function handleTypeChange(event) {
    const type = event.target.value;

    setForm((previous) => ({
      ...previous,
      type,
      // a follow-up can't be "general" - default to an account until one is picked
      link:
        type === "FOLLOW_UP" && previous.link.type === "none"
          ? { type: "account", id: "", name: "" }
          : previous.link,
    }));
  }

  function validate() {
    const next = {};

    if (canEditDetails) {
      if (!form.title.trim()) next.title = "Title is required.";
      if (form.link.type !== "none" && !form.link.id) {
        next.link = `Pick the ${form.link.type}, or choose "General task".`;
      }
      if (followUp && !form.dueDate) next.dueDate = "Choose the follow-up date.";
    }

    if (completingFollowUp) {
      if (!form.remark.trim()) next.remark = "Tell us what happened in this follow-up.";
      if (!form.nextFollowUpDate) next.nextFollowUpDate = "Pick the next follow-up date.";
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  }

  const linkFields = () => ({
    accountId: form.link.type === "account" ? form.link.id : null,
    leadId: form.link.type === "lead" ? form.link.id : null,
  });

  function buildPatch() {
    const patch = {};

    if (canEditDetails) {
      if (form.title.trim() !== task.title) patch.title = form.title;
      if (form.description.trim() !== (task.description || "")) patch.description = form.description;
      if (form.priority !== task.priority) patch.priority = form.priority;
      if (form.dueDate !== toDateInputValue(task.dueDate)) patch.dueDate = form.dueDate || null;
      if (!sameLink(form.link, getTaskLink(task) || NO_LINK)) Object.assign(patch, linkFields());
    }

    if (canChangeStatus && form.status !== task.status) patch.status = form.status;

    if (canReassign && form.assigneeId && form.assigneeId !== task.assigneeId) {
      patch.assigneeId = form.assigneeId;
    }

    if (completingFollowUp) {
      patch.remark = form.remark.trim();
      patch.nextFollowUpDate = form.nextFollowUpDate;
    }

    return patch;
  }

  async function handleSave() {
    if (!validate()) return;

    setIsSaving(true);
    try {
      if (isEdit) {
        const patch = buildPatch();

        if (Object.keys(patch).length > 0) {
          await tasksApi.update(task.id, patch);
          toast.success("Task updated.");
          onChanged?.();
        }
      } else {
        await tasksApi.create({
          type: form.type,
          title: form.title,
          description: form.description,
          priority: form.priority,
          dueDate: form.dueDate || null,
          // employees never send an assignee - the server defaults it to themselves
          ...(isLeader ? { assigneeId: form.assigneeId } : {}),
          ...linkFields(),
        });
        toast.success(form.type === "FOLLOW_UP" ? "Follow-up created." : "Task created.");
        onChanged?.();
      }

      onClose();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not save the task.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleAddComment(text) {
    try {
      setFullTask(await tasksApi.addComment(task.id, text));
      onChanged?.();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not add the update.");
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

  const title = isEdit
    ? followUp ? "Follow-up" : "Task"
    : form.type === "FOLLOW_UP" ? "New Follow-up" : "New Task";

  const link = task ? getTaskLink(task) : null;
  const kind = task ? (task.assigneeId === task.assignedById ? "todo" : "task") : null;

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title={title}
        size={isEdit ? "xl" : "lg"}
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <div>
              {canDelete && (
                <Button
                  variant="ghost"
                  leftIcon={<Trash2 size={15} className="text-danger-500" />}
                  onClick={() => setConfirmDelete(true)}
                >
                  Delete
                </Button>
              )}
            </div>

            <div className="flex gap-2">
              <Button variant="outline" onClick={onClose} disabled={isSaving}>
                {isEdit ? "Close" : "Cancel"}
              </Button>
              <Button onClick={handleSave} disabled={isSaving}>
                {isSaving ? "Saving..." : isEdit ? "Save" : "Create"}
              </Button>
            </div>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          {/* who / what, at a glance (edit only) */}
          {isEdit && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
              <TaskBadges task={{ ...task, taskKind: kind }} />
              <span>
                {kind === "todo"
                  ? `Created by ${task.assignedBy?.name || "-"} for themselves`
                  : `${task.assignedBy?.name || "-"} → ${task.assignee?.name || "-"}`}
              </span>
              {isLoading && <Spinner />}
            </div>
          )}

          {!isEdit && (
            <Select
              label="Type"
              options={TASK_TYPE_OPTIONS}
              value={form.type}
              onChange={handleTypeChange}
              helperText={
                form.type === "FOLLOW_UP"
                  ? "You'll set the next follow-up date when you complete it."
                  : undefined
              }
            />
          )}

          {isEdit && canChangeStatus && (
            <Select
              label="Status"
              options={STATUS_OPTIONS}
              value={form.status}
              onChange={(e) => update("status", e.target.value)}
            />
          )}

          {/* completing a follow-up: outcome + next date */}
          {completingFollowUp && (
            <div className="flex flex-col gap-3 rounded-lg border border-warning-500/30 bg-warning-50 p-4">
              <Textarea
                label="What happened in this follow-up?"
                required
                rows={3}
                value={form.remark}
                error={errors.remark}
                placeholder="Outcome, what was discussed..."
                onChange={(e) => update("remark", e.target.value)}
              />

              <div>
                <label className="mb-1.5 block text-sm font-medium text-ink">
                  Next follow-up date <span className="text-danger-500">*</span>
                </label>
                <DateSelector
                  mode="single"
                  value={form.nextFollowUpDate}
                  onChange={(date) => update("nextFollowUpDate", date)}
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {NEXT_DATE_SHORTCUTS.map(({ label, days }) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => update("nextFollowUpDate", inDays(days))}
                      className={`rounded-full border px-2.5 py-0.5 text-xs transition ${
                        form.nextFollowUpDate === inDays(days)
                          ? "border-primary-500 bg-primary-50 text-primary-700"
                          : "border-border bg-surface text-ink-muted hover:border-primary-300"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {errors.nextFollowUpDate ? (
                  <p className="mt-1 text-xs text-danger-600">{errors.nextFollowUpDate}</p>
                ) : (
                  <p className="mt-1 text-xs text-ink-muted">
                    Saved as the {task?.lead ? "lead's" : "account's"} follow-up date, with your remark in its history.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* details: editable, or read-only for an assignee who didn't create it */}
          {canEditDetails ? (
            <>
              <Input
                label="Title"
                required
                value={form.title}
                error={errors.title}
                placeholder={followUp ? "e.g. Call Digintra about Germany rates" : "e.g. Share updated rates with Digintra"}
                onChange={(e) => update("title", e.target.value)}
              />

              {isLeader && !isEdit && (
                <UserSearchSelect
                  label="Assign To"
                  purpose="assignment"
                  value={form.assigneeId}
                  clearable={false}
                  onChange={(value) => update("assigneeId", value || currentUser?.id)}
                  placeholder="Search employee..."
                />
              )}

              <RelatedEntitySelect
                requireLink={followUp}
                value={form.link}
                error={errors.link}
                onChange={(next) => update("link", next)}
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-ink">
                    {followUp ? "Follow-up on" : "Due Date"}
                    {followUp && <span className="text-danger-500"> *</span>}
                  </label>
                  <DateSelector
                    mode="single"
                    value={form.dueDate}
                    onChange={(date) => update("dueDate", date)}
                  />
                  {errors.dueDate && <p className="mt-1 text-xs text-danger-600">{errors.dueDate}</p>}
                </div>

                <Select
                  label="Priority"
                  options={PRIORITY_OPTIONS}
                  value={form.priority}
                  onChange={(e) => update("priority", e.target.value)}
                />
              </div>

              <Textarea
                label="Notes"
                rows={3}
                placeholder="Any context for this task..."
                value={form.description}
                onChange={(e) => update("description", e.target.value)}
              />
            </>
          ) : (
            <div className="grid grid-cols-1 gap-4 rounded-lg border border-border bg-canvas p-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <ReadOnlyRow label="Title">{task.title}</ReadOnlyRow>
              </div>
              <ReadOnlyRow label={followUp ? "Follow-up on" : "Due date"}>
                {toDateInputValue(task.dueDate) || "-"}
              </ReadOnlyRow>
              <ReadOnlyRow label="Priority">{task.priority}</ReadOnlyRow>
              <ReadOnlyRow label="Related to">
                {link ? (
                  link.type === "account" ? (
                    <Link className="text-primary-600 hover:underline" to={`/accounts/${link.id}?tab=timeline`}>
                      {link.name}
                    </Link>
                  ) : (
                    `${link.name} (lead)`
                  )
                ) : (
                  "General task"
                )}
              </ReadOnlyRow>
              {task.description && (
                <div className="sm:col-span-2">
                  <ReadOnlyRow label="Instructions">
                    <span className="whitespace-pre-wrap font-normal text-ink-muted">{task.description}</span>
                  </ReadOnlyRow>
                </div>
              )}
            </div>
          )}

          {canReassign && (
            <UserSearchSelect
              label="Assigned To"
              purpose="assignment"
              value={form.assigneeId}
              clearable={false}
              onChange={(value) => update("assigneeId", value || task.assigneeId)}
              placeholder="Search employee..."
            />
          )}

          {/* updates */}
          {isEdit && (
            <div>
              <h4 className="mb-2 text-sm font-semibold text-ink">Updates</h4>
              <CommentsThread
                comments={task.comments || []}
                currentUserName={currentUser?.name}
                onAddComment={handleAddComment}
              />
            </div>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={handleDelete}
        variant="danger"
        title="Delete this task?"
        message={`"${task?.title}" and all its updates will be permanently removed. This can't be undone.`}
        confirmLabel="Delete"
      />
    </>
  );
}
