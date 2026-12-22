import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarClock, Pencil, Search, UserRound } from "lucide-react";

import { Badge, Spinner } from "../../components/ui";

import { leadsApi } from "../../api/Leadsapi";
import { LEAD_STATUS_OPTIONS, LEAD_STATUS_VARIANT } from "../../data/Leaddata";
import { toDateInputValue } from "../../utils/formateDate";
import useDebounce from "../../hooks/useDebouce";
import { useToast } from "../../context/toastContext";

const COLUMN_PAGE_SIZE = 20;

const todayIST = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

function LeadCard({ lead, onOpen, onEdit, onMove, isDragging, onDragStart, onDragEnd }) {
  const followUp = toDateInputValue(lead.followUpDate);
  const overdue = followUp && followUp < todayIST();

  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className={`cursor-grab rounded-lg border border-border bg-surface p-3 shadow-sm transition active:cursor-grabbing ${
        isDragging ? "opacity-40" : "hover:border-primary-300 hover:shadow"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          onClick={() => onOpen(lead)}
          className="min-w-0 text-left text-sm font-semibold text-ink hover:text-primary-600"
          title="Open tasks & test traffic"
        >
          <span className="line-clamp-2 break-words">{lead.customerName}</span>
        </button>

        <button
          type="button"
          onClick={() => onEdit(lead)}
          className="shrink-0 rounded p-1 text-ink-faint hover:bg-canvas hover:text-ink"
          title="Edit lead"
        >
          <Pencil size={13} />
        </button>
      </div>

      <div className="mt-2 space-y-1 text-xs text-ink-muted">
        <p className="flex items-center gap-1.5">
          <UserRound size={12} className="shrink-0" />
          <span className="truncate">{lead.cyvoraAM?.name || "Unassigned"}</span>
        </p>

        {followUp && (
          <p className={`flex items-center gap-1.5 ${overdue ? "font-semibold text-danger-600" : ""}`}>
            <CalendarClock size={12} className="shrink-0" />
            Follow-up {followUp}
            {overdue && " (overdue)"}
          </p>
        )}

        {lead.traffic && <p className="line-clamp-1 text-ink-faint">{lead.traffic}</p>}
      </div>

      {/* touch devices can't drag - this does the same thing */}
      <select
        aria-label="Move lead to stage"
        value={lead.status}
        onChange={(e) => onMove(lead, e.target.value)}
        className="mt-2.5 w-full rounded-md border border-border bg-canvas px-2 py-1 text-xs text-ink-muted"
      >
        {LEAD_STATUS_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            Move to: {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/**
 * Pipeline board: one column per lead status. Drag a card to another column
 * (or use its "Move to" menu) to change the stage. Each column loads its own
 * first page, so a big pipeline stays fast; the table view has everything.
 *
 * `refreshKey` - change it to reload (after a lead is created / edited / deleted).
 */
export default function LeadsBoard({ refreshKey, onOpenLead, onEditLead }) {
  const toast = useToast();

  const [columns, setColumns] = useState({}); // status -> { items, total }
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 400);

  const [dragging, setDragging] = useState(null); // { id, from }
  const [overColumn, setOverColumn] = useState(null);

  // Ignore responses from an older request when the user types quickly
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const current = ++requestId.current;
    setIsLoading(true);

    try {
      const results = await Promise.all(
        LEAD_STATUS_OPTIONS.map((option) =>
          leadsApi.list({ status: option.value, limit: COLUMN_PAGE_SIZE, search: debouncedSearch }),
        ),
      );

      if (current !== requestId.current) return;

      const next = {};
      LEAD_STATUS_OPTIONS.forEach((option, index) => {
        next[option.value] = {
          items: results[index]?.data || [],
          total: results[index]?.pagination?.total || 0,
        };
      });
      setColumns(next);
    } catch (err) {
      if (current === requestId.current) {
        toast.error(err?.response?.data?.message || "Could not load the pipeline.");
      }
    } finally {
      if (current === requestId.current) setIsLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  async function moveLead(lead, to) {
    const from = lead.status;
    if (!to || to === from) return;

    // optimistic: move the card now, roll back if the server says no
    const snapshot = columns;
    setColumns((previous) => {
      const next = { ...previous };
      next[from] = { items: previous[from].items.filter((item) => item.id !== lead.id), total: Math.max(0, previous[from].total - 1) };
      next[to] = { items: [{ ...lead, status: to }, ...(previous[to]?.items || [])], total: (previous[to]?.total || 0) + 1 };
      return next;
    });

    try {
      await leadsApi.update(lead.id, { status: to });
    } catch (err) {
      setColumns(snapshot);
      toast.error(err?.response?.data?.message || "Could not move the lead.");
    }
  }

  function handleDrop(event, status) {
    event.preventDefault();
    setOverColumn(null);

    if (!dragging) return;

    const lead = columns[dragging.from]?.items.find((item) => item.id === dragging.id);
    setDragging(null);

    if (lead) moveLead(lead, status);
  }

  return (
    <section className="rounded-lg border border-border bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
        <div className="relative w-full max-w-xs">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search leads..."
            className="w-full rounded-md border border-border bg-canvas py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-faint focus:border-primary-500 focus:outline-none"
          />
        </div>

        {isLoading && (
          <span className="flex items-center gap-2 text-xs text-ink-muted">
            <Spinner /> Loading pipeline...
          </span>
        )}
      </div>

      <div className="flex gap-3 overflow-x-auto p-4">
        {LEAD_STATUS_OPTIONS.map((option) => {
          const column = columns[option.value] || { items: [], total: 0 };
          const isOver = overColumn === option.value && dragging?.from !== option.value;

          return (
            <div
              key={option.value}
              onDragOver={(e) => {
                e.preventDefault();
                setOverColumn(option.value);
              }}
              onDragLeave={() => setOverColumn((current) => (current === option.value ? null : current))}
              onDrop={(e) => handleDrop(e, option.value)}
              className={`flex max-h-[62vh] w-72 shrink-0 flex-col rounded-lg border bg-canvas/60 ${
                isOver ? "border-primary-400 bg-primary-50" : "border-border"
              }`}
            >
              <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2.5">
                <Badge variant={LEAD_STATUS_VARIANT[option.value] || "neutral"}>{option.label}</Badge>
                <span className="text-xs font-medium tabular-nums text-ink-muted">{column.total}</span>
              </div>

              <div className="flex-1 space-y-2 overflow-y-auto p-2">
                {column.items.length === 0 && !isLoading && (
                  <p className="px-2 py-6 text-center text-xs text-ink-faint">No leads</p>
                )}

                {column.items.map((lead) => (
                  <LeadCard
                    key={lead.id}
                    lead={lead}
                    onOpen={onOpenLead}
                    onEdit={onEditLead}
                    onMove={moveLead}
                    isDragging={dragging?.id === lead.id}
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", lead.id);
                      setDragging({ id: lead.id, from: option.value });
                    }}
                    onDragEnd={() => {
                      setDragging(null);
                      setOverColumn(null);
                    }}
                  />
                ))}

                {column.total > column.items.length && (
                  <p className="px-2 py-2 text-center text-xs text-ink-muted">
                    +{column.total - column.items.length} more - use the table view or search
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
