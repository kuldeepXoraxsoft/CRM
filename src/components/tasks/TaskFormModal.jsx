import { useEffect, useState } from "react";

import { Modal, Button, Input, Select, Textarea, UserSearchSelect } from "../ui";
import DateSelector from "../ui/DateSelector";
import RelatedEntitySelect from "./RelatedEntitySelect";

import { tasksApi } from "../../api/Tasksapi";
import { PRIORITY_OPTIONS, TASK_TYPE_OPTIONS, getTaskLink } from "../../data/Taskdata";
import { toDateInputValue } from "../../utils/formateDate";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/toastContext";

const NO_LINK = { type: "none", id: "", name: "" };

function buildInitialForm(task, defaultLink, currentUserId, initialType = "TASK") {
  if (task) {
    return {
      type: task.type || "TASK",
      nextFollowUpDate: toDateInputValue(task.nextFollowUpDate),
      title: task.title || "",
      description: task.description || "",
      priority: task.priority || "Medium",
      dueDate: toDateInputValue(task.dueDate),
      assigneeId: task.assigneeId,
      link: getTaskLink(task) || NO_LINK,
    };
  }

  return {
    type: initialType,
    nextFollowUpDate: "",
    title: "",
    description: "",
    priority: "Medium",
    dueDate: "",
    assigneeId: currentUserId,
    link: defaultLink || NO_LINK,
  };
}

/**
 * One modal for creating AND editing a task.
 *
 *  - Everyone can create a task. Employees always create it for themselves;
 *    managers / admins also get an "Assign To" picker.
 *  - `defaultLink` ({ type, id, name }) pre-fills the account / lead, e.g. when
 *    "Add task" is pressed on an account's timeline.
 *  - `onSaved(task)` fires after a successful save; the parent refreshes itself.
 */
export default function TaskFormModal({
  isOpen,
  onClose,
  task = null,
  defaultLink = null,
  initialType = "TASK",
  onSaved,
}) {
  const { currentUser, can } = useAuth();
  const toast = useToast();

  const isEdit = Boolean(task);
  const canPickAssignee = can("ASSIGN_TASK");

  const [form, setForm] = useState(() => buildInitialForm(task, defaultLink, currentUser?.id, initialType));
  const [errors, setErrors] = useState({});
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setForm(buildInitialForm(task, defaultLink, currentUser?.id, initialType));
      setErrors({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, task?.id]);

  function update(field, value) {
    setForm((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => ({ ...previous, [field]: undefined }));
  }

  const isFollowUpForm = form.type === "FOLLOW_UP";

  function handleTypeChange(event) {
    const type = event.target.value;
    setForm((previous) => ({
      ...previous,
      type,
      // follow-ups can't be "general": default to an account until one is picked
      link: type === "FOLLOW_UP" && previous.link.type === "none"
        ? { type: "account", id: "", name: "" }
        : previous.link,
    }));
  }

  function validate() {
    const next = {};
    if (!form.title.trim()) next.title = "Task title is required.";
    if (isFollowUpForm) {
      if (!form.dueDate) next.dueDate = "Choose when this follow-up is due.";
      if (!form.nextFollowUpDate) next.nextFollowUpDate = "Choose the next follow-up date.";
    }
    if (form.link.type !== "none" && !form.link.id) {
      next.link = `Please pick the ${form.link.type}, or choose "General task".`;
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit() {
    if (!validate()) return;

    const linkFields = {
      accountId: form.link.type === "account" ? form.link.id : null,
      leadId: form.link.type === "lead" ? form.link.id : null,
    };

    setIsSaving(true);
    try {
      let saved;

      if (isEdit) {
        const patch = {
          title: form.title,
          description: form.description,
          priority: form.priority,
          dueDate: form.dueDate || null,
          ...(isFollowUpForm ? { nextFollowUpDate: form.nextFollowUpDate } : {}),
          ...linkFields,
        };
        if (canPickAssignee && form.assigneeId && form.assigneeId !== task.assigneeId) {
          patch.assigneeId = form.assigneeId;
        }
        saved = await tasksApi.update(task.id, patch);
      } else {
        saved = await tasksApi.create({
          type: form.type,
          nextFollowUpDate: isFollowUpForm ? form.nextFollowUpDate : undefined,
          title: form.title,
          description: form.description,
          priority: form.priority,
          dueDate: form.dueDate || null,
          // employees never send an assignee - the server defaults it to themselves
          ...(canPickAssignee ? { assigneeId: form.assigneeId } : {}),
          ...linkFields,
        });
      }

      toast.success(isEdit ? "Task updated." : "Task created.");
      onSaved?.(saved);
      onClose();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not save the task.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`${isEdit ? "Edit" : "New"} ${isFollowUpForm ? "Follow-up" : "Task"}`}
      size="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={isSaving}>
            {isSaving ? "Saving..." : isEdit ? "Save Changes" : "Create Task"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {!isEdit && (
          <Select
            label="Type"
            options={TASK_TYPE_OPTIONS}
            value={form.type}
            onChange={handleTypeChange}
            helperText={
              isFollowUpForm
                ? "Completing a follow-up sets the next follow-up date on its account / lead."
                : undefined
            }
          />
        )}

        <Input
          label="Task Title"
          required
          value={form.title}
          error={errors.title}
          placeholder="e.g. Share updated rates with Digintra"
          onChange={(e) => update("title", e.target.value)}
        />

        {canPickAssignee && (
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
          requireLink={isFollowUpForm}
          value={form.link}
          error={errors.link}
          onChange={(link) => update("link", link)}
        />

        <div className="grid grid-cols-2 gap-4">
          <Select
            label="Priority"
            options={PRIORITY_OPTIONS}
            value={form.priority}
            onChange={(e) => update("priority", e.target.value)}
          />

          <div>
            <label className="mb-1.5 block text-sm font-medium text-ink">
              {isFollowUpForm ? "Follow-up Due" : "Due Date"}
              {isFollowUpForm && <span className="text-danger-500"> *</span>}
            </label>
            <DateSelector
              mode="single"
              value={form.dueDate}
              onChange={(date) => update("dueDate", date)}
            />
            {errors.dueDate && <p className="mt-1 text-xs text-danger-600">{errors.dueDate}</p>}
          </div>
        </div>

        {isFollowUpForm && (
          <div>
            <label className="mb-1.5 block text-sm font-medium text-ink">
              Next Follow-up Date <span className="text-danger-500">*</span>
            </label>
            <DateSelector
              mode="single"
              value={form.nextFollowUpDate}
              onChange={(date) => update("nextFollowUpDate", date)}
            />
            <p className="mt-1 text-xs text-ink-muted">
              Becomes the {form.link.type === "lead" ? "lead's" : "account's"} follow-up date once this is completed.
            </p>
            {errors.nextFollowUpDate && (
              <p className="mt-1 text-xs text-danger-600">{errors.nextFollowUpDate}</p>
            )}
          </div>
        )}

        <Textarea
          label="Notes / Instructions"
          rows={4}
          placeholder="Any context for this task..."
          value={form.description}
          onChange={(e) => update("description", e.target.value)}
        />
      </div>
    </Modal>
  );
}
