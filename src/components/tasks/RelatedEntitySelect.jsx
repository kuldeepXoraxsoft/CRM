import { useCallback, useRef } from "react";

import { Select, SearchSelect } from "../ui";
import { accountsApi } from "../../api/Accountsapi";
import { leadsApi } from "../../api/Leadsapi";

const TYPE_OPTIONS = [
  { value: "none", label: "General task (not linked)" },
  { value: "account", label: "Account" },
  { value: "lead", label: "Lead" },
];

/**
 * Optional "related to" picker for a task.
 *
 * value:    { type: "none" | "account" | "lead", id: string, name: string }
 * onChange: receives the next value object
 */
// requireLink: hides "General" - used by follow-ups, which must belong to an account or lead.
export default function RelatedEntitySelect({ value, onChange, error, disabled = false, requireLink = false }) {
  // id -> name for everything the search has returned, so picking an option
  // can store its label (SearchSelect only hands back the id).
  const namesRef = useRef(new Map());

  const api = value.type === "lead" ? leadsApi : accountsApi;

  const search = useCallback(
    async (query) => {
      const result = await api.list({ search: query, limit: 20 });
      const options = (result?.data || []).map((row) => ({
        value: row.id,
        label: row.customerName,
      }));

      options.forEach((option) => namesRef.current.set(option.value, option.label));
      return options;
    },
    [api],
  );

  function handleTypeChange(event) {
    onChange({ type: event.target.value, id: "", name: "" });
  }

  function handleEntityChange(id) {
    onChange({
      ...value,
      id: id || "",
      name: id ? namesRef.current.get(id) || value.name : "",
    });
  }

  const selectedOptions = value.id ? [{ value: value.id, label: value.name || "Selected" }] : [];

  return (
    <div className="flex flex-col gap-3">
      <Select
        label="Related To"
        options={requireLink ? TYPE_OPTIONS.filter((option) => option.value !== "none") : TYPE_OPTIONS}
        value={value.type}
        disabled={disabled}
        onChange={handleTypeChange}
      />

      {value.type !== "none" && (
        <SearchSelect
          // remount when switching account <-> lead so stale results never show
          key={value.type}
          label={value.type === "lead" ? "Lead" : "Account"}
          required
          options={selectedOptions}
          value={value.id}
          onChange={handleEntityChange}
          onSearch={search}
          debounceMs={350}
          disabled={disabled}
          error={error}
          placeholder={value.type === "lead" ? "Search lead..." : "Search account..."}
          searchPlaceholder="Type a customer name..."
        />
      )}
    </div>
  );
}
