import { useEffect, useState } from "react";

import {
  Modal,
  Button,
  Input,
  Select,
  Textarea,
  UserSearchSelect,
} from "../ui";
import DateSelector from "../ui/DateSelector";
import EntityPicker from "./EntityPicker";

import { tasksApi } from "../../api/Tasksapi";
import { PRIORITY_OPTIONS } from "../../data/Taskdata";
import { toDateInputValue } from "../../utils/formateDate";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/toastContext";
import { getTaskLink } from "./taskUtils";

const NO_LINK = { type: "none", id: null, name: "" };

function buildInitialForm(task, defaultLink, currentUserId) {
  const link = task ? getTaskLink(task) : defaultLink;

  return {
    title: task?.title || "",
    managerNotes: task?.managerNotes || "",
    priority: task?.priority || "Medium",
    dueDate: toDateInputValue(task?.dueDate),
    assigneeId: task?.assigneeId || currentUserId || "",
    link: link
      ? { type: link.type, id: link.id, name: link.name || "" }
      : NO_LINK,
  };
}

/**
 * Create or edit a task - the one form used everywhere (Tasks page,
 * dashboard, account timeline, lead timeline).
 *
 *  - Employees always create tasks for themselves.
 *  - Managers / admins can also pick an employee to assign it to.
 *  - "Related to" is optional: General, an Account, or a Lead.
 *
 * Props:
 *  - task:        pass an existing task to edit it
 *  - defaultLink: { type: "account" | "lead", id, name } to pre-select a link
 *  - lockLink:    true when opened from an account/lead (link can't be changed)
 *  - onSaved(task, mode): called with the saved task; mode is "create" | "edit"
 */
export default function TaskFormModal({
  isOpen,
  onClose,
  onSaved,
  task = null,
  defaultLink = null,
  lockLink = false,
}) {
  const { currentUser, can } = useAuth();
  const { success, error: toastError } = useToast();

  const isEdit = Boolean(task);
  const canAssign = can("ASSIGN_TASK");

  const [form, setForm] = useState(() =>
    buildInitialForm(task, defaultLink, currentUser?.id),
  );
  const [errors, setErrors] = useState({});
  const [isSaving, setIsSaving] = useState(false);

  // Reset every time the modal opens (or switches to another task / link).
  // Primitive deps on purpose: callers often pass `defaultLink` as an inline
  // object, which must not wipe what the user is typing on every re-render.
  useEffect(() => {
    if (!isOpen) return;
    setForm(buildInitialForm(task, defaultLink, currentUser?.id));
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, task?.id, defaultLink?.type, defaultLink?.id, currentUser?.id]);

  function update(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  }

  function validate() {
    const next = {};

    if (!form.title.trim()) next.title = "Task title is required.";

    if (form.link.type !== "none" && !form.link.id) {
      next.link = `Pick a ${form.link.type} or choose General.`;
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit() {
    if (!validate()) return;

    const payload = {
      title: form.title.trim(),
      managerNotes: form.managerNotes.trim(),
      priority: form.priority,
      dueDate: form.dueDate || null,
      accountId: form.link.type === "account" ? form.link.id : null,
      leadId: form.link.type === "lead" ? form.link.id : null,
    };

    setIsSaving(true);

    try {
      let saved;

      if (isEdit) {
        saved = await tasksApi.update(task.id, payload);
      } else {
        saved = await tasksApi.create({
          ...payload,
          // Employees never send an assignee - the server uses themselves.
          ...(canAssign && form.assigneeId ? { assigneeId: form.assigneeId } : {}),
        });
      }

      success(isEdit ? "Task updated." : "Task created.");
      onSaved?.(saved, isEdit ? "edit" : "create");
      onClose();
    } catch (err) {
      toastError(err?.response?.data?.message || "Could not save the task.");
    } finally {
      setIsSaving(false);
    }
  }

  const assigningToOther =
    canAssign && form.assigneeId && form.assigneeId !== currentUser?.id;

  const notesLabel = isEdit
    ? task.assigneeId === task.assignedById
      ? "Notes"
      : "Instructions"
    : assigningToOther
      ? "Instructions"
      : "Notes";

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? "Edit Task" : "New Task"}
      size="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={isSaving}>
            {isSaving ? "Saving..." : isEdit ? "Save changes" : "Create task"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Input
          label="Task Title"
          required
          value={form.title}
          error={errors.title}
          placeholder="e.g. Send updated rates for Germany route"
          onChange={(e) => update("title", e.target.value)}
        />

        {/* Manager / admin can give the task to someone; employees cannot. */}
        {canAssign && !isEdit && (
          <UserSearchSelect
            label="Assign To"
            purpose="assignment"
            value={form.assigneeId}
            onChange={(value) => update("assigneeId", value)}
            placeholder="Search employee..."
            helperText={
              assigningToOther
                ? "This will be sent to them as an assigned task."
                : "Assigned to you - it will be saved as your own todo."
            }
          />
        )}

        {!canAssign && !isEdit && (
          <p className="rounded-md bg-canvas px-3 py-2 text-xs text-ink-muted">
            This task is for you. Your manager will be able to see it and comment on it.
          </p>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            label="Priority"
            options={PRIORITY_OPTIONS}
            value={form.priority}
            onChange={(e) => update("priority", e.target.value)}
          />

          <div>
            <label className="mb-1.5 block text-sm font-medium text-ink">
              Due Date
            </label>
            <DateSelector
              mode="single"
              value={form.dueDate}
              onChange={(date) => update("dueDate", date)}
            />
          </div>
        </div>

        <EntityPicker
          value={form.link}
          error={errors.link}
          disabled={lockLink}
          onChange={(link) => update("link", link)}
        />

        <Textarea
          label={notesLabel}
          rows={4}
          placeholder={
            notesLabel === "Instructions"
              ? "Any context or instructions for the employee..."
              : "Anything you want to remember about this task..."
          }
          value={form.managerNotes}
          onChange={(e) => update("managerNotes", e.target.value)}
        />
      </div>
    </Modal>
  );
}