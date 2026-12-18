import { useCallback, useState } from "react";

import TaskFormModal from "./TaskFormModal";
import TaskDetailsModal from "./TaskDetailsModal";

/**
 * Wires the create/edit form and the details modal together so a page only
 * needs:
 *
 *   const { openCreate, openDetails, modals } = useTaskModals({ onChanged: reload });
 *   ...
 *   return <>{page}{modals}</>;
 *
 * `onChanged` runs after anything is created, edited, updated, commented on or
 * deleted - use it to refetch.
 */
export default function useTaskModals({ onChanged, defaultLink = null } = {}) {
  const [form, setForm] = useState({ open: false, task: null });
  const [details, setDetails] = useState({ open: false, task: null });

  const openCreate = useCallback(() => setForm({ open: true, task: null }), []);
  const openDetails = useCallback((task) => setDetails({ open: true, task }), []);

  const closeForm = () => setForm((previous) => ({ ...previous, open: false }));
  const closeDetails = () => setDetails((previous) => ({ ...previous, open: false }));

  function handleEdit(task) {
    closeDetails();
    setForm({ open: true, task });
  }

  const modals = (
    <>
      <TaskFormModal
        isOpen={form.open}
        onClose={closeForm}
        task={form.task}
        defaultLink={defaultLink}
        onSaved={() => onChanged?.()}
      />

      <TaskDetailsModal
        isOpen={details.open}
        onClose={closeDetails}
        task={details.task}
        onChanged={onChanged}
        onEdit={handleEdit}
      />
    </>
  );

  return { openCreate, openDetails, modals };
}
