import { useCallback, useState } from "react";

import TaskModal from "./TaskModal";

/**
 * Gives a page the task modal in one line:
 *
 *   const { openCreate, openDetails, modals } = useTaskModals({ onChanged: reload });
 *   ...
 *   return <>{page}{modals}</>;
 *
 *   openCreate("TASK" | "FOLLOW_UP") - new task / follow-up
 *   openDetails(task)                - view & edit an existing one
 *
 * `onChanged` runs after anything is created, edited, commented on or deleted -
 * use it to refetch. `defaultLink` ({ type, id, name }) pre-fills "Related To".
 */
export default function useTaskModals({ onChanged, defaultLink = null } = {}) {
  // `session` changes on every open, so the modal remounts with fresh state each time.
  const [state, setState] = useState({ open: false, task: null, type: "TASK", session: 0 });

  const openCreate = useCallback(
    (type) =>
      setState((previous) => ({
        open: true,
        task: null,
        type: type === "FOLLOW_UP" ? "FOLLOW_UP" : "TASK",
        session: previous.session + 1,
      })),
    [],
  );

  const openDetails = useCallback(
    (task) => setState((previous) => ({ open: true, task, type: "TASK", session: previous.session + 1 })),
    [],
  );

  const modals = (
    <TaskModal
      key={state.session}
      isOpen={state.open}
      onClose={() => setState((previous) => ({ ...previous, open: false }))}
      task={state.task}
      initialType={state.type}
      defaultLink={defaultLink}
      onChanged={onChanged}
    />
  );

  return { openCreate, openDetails, modals };
}
