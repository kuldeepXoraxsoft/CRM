import { useEffect, useState } from "react";

import { Modal, Button, Input, Select, Textarea, UserSearchSelect } from "../ui";
import DateSelector from "../ui/DateSelector";
import RelatedEntitySelect from "./RelatedEntitySelect";

import { tasksApi } from "../../api/Tasksapi";
import { PRIORITY_OPTIONS, getTaskLink } from "../../data/Taskdata";
import { toDateInputValue } from "../../utils/formateDate";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/toastContext";

const NO_LINK = { type: "none", id: "", name: "" };

function buildInitialForm(task, defaultLink, currentUserId) {
  if (task) {
    return {
      title: task.title || "",
      description: task.description || "",
      priority: task.priority || "Medium",
      dueDate: toDateInputValue(task.dueDate),
      assigneeId: task.assigneeId,
      link: getTaskLink(task) || NO_LINK,
    };
  }

  return {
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
export default function TaskFormModal({ isOpen, onClose, task = null, defaultLink = null, onSaved }) {
  const { currentUser, can } = useAuth();
  const toast = useToast();

  const isEdit = Boolean(task);
  const canPickAssignee = can("ASSIGN_TASK");

  const [form, setForm] = useState(() => buildInitialForm(task, defaultLink, currentUser?.id));
  const [errors, setErrors] = useState({});
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setForm(buildInitialForm(task, defaultLink, currentUser?.id));
      setErrors({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, task?.id]);

  function update(field, value) {
    setForm((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => ({ ...previous, [field]: undefined }));
  }

  function validate() {
    const next = {};
    if (!form.title.trim()) next.title = "Task title is required.";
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
          ...linkFields,
        };
        if (canPickAssignee && form.assigneeId && form.assigneeId !== task.assigneeId) {
          patch.assigneeId = form.assigneeId;
        }
        saved = await tasksApi.update(task.id, patch);
      } else {
        saved = await tasksApi.create({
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
      title={isEdit ? "Edit Task" : "New Task"}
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
            <label className="mb-1.5 block text-sm font-medium text-ink">Due Date</label>
            <DateSelector
              mode="single"
              value={form.dueDate}
              onChange={(date) => update("dueDate", date)}
            />
          </div>
        </div>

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
