import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Building2, ClipboardList, CornerDownLeft, PhoneCall, Search, UserPlus } from "lucide-react";

import { accountsApi } from "../api/Accountsapi";
import { leadsApi } from "../api/Leadsapi";
import { getNavItems } from "../config/navigation";
import useDebounce from "../hooks/useDebouce";
import { useAuth } from "../context/AuthContext";

export const OPEN_PALETTE_EVENT = "open-command-palette";

const QUICK_ACTIONS = [
  { id: "new-task", label: "Create task", hint: "Action", icon: ClipboardList, to: "/tasks?new=task" },
  { id: "new-followup", label: "Create follow-up", hint: "Action", icon: PhoneCall, to: "/tasks?new=followup" },
  { id: "new-lead", label: "Add lead", hint: "Action", icon: UserPlus, to: "/leads?new=1" },
];

/**
 * Ctrl/Cmd + K: find any lead or account by name, jump to a page, or start a
 * task / follow-up / lead from anywhere. Arrow keys + Enter work; Esc closes.
 * Other code can open it with `window.dispatchEvent(new Event(OPEN_PALETTE_EVENT))`.
 */
export default function CommandPalette() {
  const navigate = useNavigate();
  const { currentUser } = useAuth();

  const role = currentUser?.role;
  const enabled = Boolean(role) && role !== "superAdmin";

  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [records, setRecords] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const inputRef = useRef(null);
  const listRef = useRef(null);
  const debounced = useDebounce(query.trim(), 250);

  const close = useCallback(() => {
    setIsOpen(false);
    setQuery("");
    setRecords([]);
    setActiveIndex(0);
  }, []);

  // open: Ctrl/Cmd+K, or the navbar button
  useEffect(() => {
    if (!enabled) return undefined;

    const onKeyDown = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setIsOpen((open) => !open);
      }
    };
    const onOpen = () => setIsOpen(true);

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener(OPEN_PALETTE_EVENT, onOpen);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(OPEN_PALETTE_EVENT, onOpen);
    };
  }, [enabled]);

  useEffect(() => {
    if (isOpen) inputRef.current?.focus();
  }, [isOpen]);

  // search leads + accounts
  // `debounced` lags the input; ignore it until it has caught up, so a stale
  // term (e.g. from before the palette was closed) never produces results.
  const term = debounced === query.trim() ? debounced : "";

  useEffect(() => {
    if (!isOpen || term.length < 2) {
      setRecords([]);
      setIsSearching(false);
      return undefined;
    }

    let cancelled = false;
    setIsSearching(true);

    Promise.allSettled([
      leadsApi.list({ search: term, limit: 5 }),
      accountsApi.list({ search: term, limit: 5 }),
    ]).then(([leads, accounts]) => {
      if (cancelled) return;

      const toRows = (result, type) =>
        result.status === "fulfilled"
          ? (result.value?.data || []).map((row) => ({
              id: `${type}-${row.id}`,
              label: row.customerName,
              hint: type === "lead" ? `Lead · ${row.status}` : `Account · ${row.status}`,
              icon: type === "lead" ? UserPlus : Building2,
              to: type === "lead" ? `/leads/${row.id}` : `/accounts/${row.id}`,
            }))
          : [];

      setRecords([...toRows(leads, "lead"), ...toRows(accounts, "account")]);
      setIsSearching(false);
    });

    return () => {
      cancelled = true;
    };
  }, [term, isOpen]);

  const pages = useMemo(
    () =>
      enabled
        ? getNavItems(role).map((item) => ({
            id: `page-${item.to}`,
            label: item.label,
            hint: "Go to",
            icon: item.icon,
            to: item.to,
          }))
        : [],
    [enabled, role],
  );

  const sections = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const matches = (item) => !needle || item.label.toLowerCase().includes(needle);

    return [
      { title: "Leads & accounts", items: records },
      { title: "Quick actions", items: QUICK_ACTIONS.filter(matches) },
      { title: "Go to", items: pages.filter(matches) },
    ].filter((section) => section.items.length > 0);
  }, [query, records, pages]);

  const flat = useMemo(() => sections.flatMap((section) => section.items), [sections]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, records.length]);

  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  function go(item) {
    close();
    navigate(item.to);
  }

  function onInputKeyDown(event) {
    if (event.key === "Escape") {
      close();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => (flat.length ? (index + 1) % flat.length : 0));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => (flat.length ? (index - 1 + flat.length) % flat.length : 0));
    } else if (event.key === "Enter" && flat[activeIndex]) {
      event.preventDefault();
      go(flat[activeIndex]);
    }
  }

  if (!enabled || !isOpen) return null;

  let runningIndex = -1;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center bg-black/40 px-4 pt-[12vh]"
      onMouseDown={close}
      role="presentation"
    >
      <div
        role="dialog"
        aria-label="Search and quick actions"
        className="w-full max-w-xl overflow-hidden rounded-xl border border-border bg-surface shadow-2xl"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-border px-4">
          <Search size={17} className="shrink-0 text-ink-muted" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder="Search leads & accounts, or type a command..."
            className="h-12 w-full bg-transparent text-sm text-ink outline-none placeholder:text-ink-faint"
          />
          <kbd className="hidden shrink-0 rounded border border-border px-1.5 py-0.5 text-[10px] text-ink-muted sm:block">
            Esc
          </kbd>
        </div>

        <div ref={listRef} className="max-h-[50vh] overflow-y-auto p-2">
          {sections.map((section) => (
            <div key={section.title} className="mb-1">
              <p className="px-2 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wide text-ink-faint">
                {section.title}
              </p>

              {section.items.map((item) => {
                runningIndex += 1;
                const index = runningIndex;
                const active = index === activeIndex;
                const Icon = item.icon;

                return (
                  <button
                    key={item.id}
                    type="button"
                    data-active={active}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => go(item)}
                    className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm ${
                      active ? "bg-primary-50 text-ink" : "text-ink-muted"
                    }`}
                  >
                    <Icon size={16} className="shrink-0" />
                    <span className="min-w-0 flex-1 truncate font-medium text-ink">{item.label}</span>
                    <span className="shrink-0 text-xs text-ink-faint">{item.hint}</span>
                    {active && <CornerDownLeft size={13} className="shrink-0 text-ink-faint" />}
                  </button>
                );
              })}
            </div>
          ))}

          {isSearching && <p className="px-3 py-3 text-xs text-ink-muted">Searching...</p>}

          {!isSearching && flat.length === 0 && (
            <p className="px-3 py-6 text-center text-sm text-ink-muted">No results for &ldquo;{query.trim()}&rdquo;</p>
          )}
        </div>
      </div>
    </div>
  );
}