import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { Plus, ClipboardList, Users, Pencil, CheckCircle2, Circle, Building2, UserRound, PhoneCall, Download } from "lucide-react";

import { Button, Badge, Select } from "../../components/ui";
import DataTable from "../../components/ui/DataTable";
import Tabs from "../../components/ui/Tabs";
import useTaskModals from "../../components/tasks/useTaskModals";
import TaskBadges from "../../components/tasks/TaskBadges";

import { tasksApi } from "../../api/Tasksapi";
import {
  PRIORITY_VARIANT,
  STATUS_VARIANT,
  getTaskLink,
  isFollowUp,
  isTaskOverdue,
} from "../../data/Taskdata";
import { toDateInputValue } from "../../utils/formateDate";
import { downloadTaskWorkbook } from "../../utils/exportTasks";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/toastContext";

import "./tasks.css";

const STATUS_FILTERS = [
  { value: "", label: "All statuses" },
  { value: "open", label: "Open (not completed)" },
  { value: "Pending", label: "Pending" },
  { value: "In Progress", label: "In Progress" },
  { value: "Completed", label: "Completed" },
];

const LINK_FILTERS = [
  { value: "", label: "All tasks" },
  { value: "account", label: "Account tasks" },
  { value: "lead", label: "Lead tasks" },
  { value: "general", label: "General tasks" },
];

const TYPE_FILTERS = [
  { value: "", label: "Tasks & follow-ups" },
  { value: "TASK", label: "Tasks only" },
  { value: "FOLLOW_UP", label: "Follow-ups only" },
];

const DUE_FILTERS = [
  { value: "", label: "Any due date" },
  { value: "today", label: "Due today" },
  { value: "overdue", label: "Overdue" },
];

const formatDate = (value) => toDateInputValue(value) || "-";

function RelatedCell({ task }) {
  const link = getTaskLink(task);

  if (!link) return <span className="text-ink-faint">General</span>;

  const content = (
    <span className="inline-flex max-w-[200px] items-center gap-1.5">
      {link.type === "account" ? <Building2 size={13} /> : <UserRound size={13} />}
      <span className="truncate">{link.name}</span>
    </span>
  );

  return link.type === "account" ? (
    <Link
      to={`/accounts/${link.id}?tab=timeline`}
      onClick={(e) => e.stopPropagation()}
      className="text-primary-600 hover:underline"
    >
      {content}
    </Link>
  ) : (
    <span className="text-ink-muted">{content}</span>
  );
}

/**
 * One task table. `scope="mine"` lists the tasks assigned to the current user;
 * `scope="team"` lists everything the user's role may see (manager: self +
 * direct employees, admin: whole department).
 */
function TaskTable({ scope, initialFilters, onNewTask, refreshSignal }) {
  const { currentUser, can } = useAuth();
  const toast = useToast();

  const [tasks, setTasks] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(initialFilters.status || "");
  const [link, setLink] = useState("");
  const [type, setType] = useState("");
  const [due, setDue] = useState(initialFilters.due || "");
  const assigneeId = initialFilters.assigneeId || "";

  const [refreshKey, setRefreshKey] = useState(0);
  const reload = useCallback(() => setRefreshKey((key) => key + 1), []);

  const { openDetails, modals } = useTaskModals({ onChanged: reload });

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);

    tasksApi
      .list({
        page,
        limit,
        search,
        status,
        link,
        type,
        due,
        assigneeId: scope === "team" ? assigneeId : "",
        scope: scope === "mine" ? "mine" : "",
      })
      .then((result) => {
        if (cancelled) return;
        setTasks(result.data || []);
        setPagination(result.pagination || { total: 0, totalPages: 0 });
      })
      .catch((err) => !cancelled && toast.error(err?.response?.data?.message || "Could not load tasks."))
      .finally(() => !cancelled && setIsLoading(false));

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, page, limit, search, status, link, type, due, assigneeId, refreshKey, refreshSignal]);

  async function toggleComplete(task) {
    // Completing a follow-up needs an outcome remark - handled in the details modal.
    if (isFollowUp(task) && task.status !== "Completed") {
      openDetails(task);
      return;
    }

    try {
      await tasksApi.update(task.id, { status: task.status === "Completed" ? "Pending" : "Completed" });
      reload();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not update the task.");
    }
  }

  // Exports every task matching the current filters + search (not just this
  // page), together with all of its updates/comments, as an Excel file.
  async function handleExport() {
    setIsExporting(true);

    try {
      const result = await tasksApi.export({
        search,
        status,
        link,
        type,
        due,
        assigneeId: scope === "team" ? assigneeId : "",
        scope: scope === "mine" ? "mine" : "",
      });

      const exported = result.data || [];

      if (exported.length === 0) {
        toast.error("There are no tasks to export for the current filters.");
        return;
      }

      const stamp = new Date().toISOString().slice(0, 10);
      downloadTaskWorkbook(exported, `tasks-${scope === "mine" ? "my" : "team"}-${stamp}.xlsx`);

      if (result.truncated) {
        toast.error(`Exported the latest ${result.limit} tasks only. Narrow the filters to export the rest.`);
      } else {
        toast.success(`Exported ${exported.length} task${exported.length === 1 ? "" : "s"}.`);
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not export tasks.");
    } finally {
      setIsExporting(false);
    }
  }

  function changeFilter(setter) {
    return (event) => {
      setter(event.target.value);
      setPage(1);
    };
  }

  const columns = useMemo(
    () => [
      {
        key: "complete",
        label: "",
        width: "36px",
        render: (row) => {
          const canToggle = can("ASSIGN_TASK") || row.assigneeId === currentUser?.id;
          const done = row.status === "Completed";

          return (
            <button
              type="button"
              disabled={!canToggle}
              title={done ? "Mark as pending" : "Mark as completed"}
              className="disabled:cursor-not-allowed disabled:opacity-40"
              onClick={(e) => {
                e.stopPropagation();
                toggleComplete(row);
              }}
            >
              {done ? (
                <CheckCircle2 size={19} className="text-success-500" />
              ) : (
                <Circle size={19} className="text-ink-faint hover:text-primary-500" />
              )}
            </button>
          );
        },
      },
      {
        key: "title",
        label: "Title",
        render: (row) => (
          <span
            className={`block max-w-xs truncate ${
              row.status === "Completed" ? "text-ink-faint line-through" : "text-ink"
            }`}
          >
            {row.title}
          </span>
        ),
      },
      {
        key: "taskKind",
        label: "Type",
        render: (row) => (
          <span className="flex flex-wrap gap-1">
            <TaskBadges task={row} />
          </span>
        ),
      },
      { key: "related", label: "Related To", render: (row) => <RelatedCell task={row} /> },
      { key: "assignedBy", label: "Created / Assigned By", render: (row) => row.assignedBy?.name || "-" },
      { key: "assignee", label: "Assigned To", render: (row) => row.assignee?.name || "-" },
      {
        key: "dueDate",
        label: "Due Date",
        render: (row) => (
          <span className={isTaskOverdue(row) ? "font-semibold text-danger-600" : ""}>
            {formatDate(row.dueDate)}
            {isTaskOverdue(row) && " (Overdue)"}
          </span>
        ),
      },
      {
        key: "nextFollowUpDate",
        label: "Next Follow-up",
        render: (row) => (isFollowUp(row) ? formatDate(row.nextFollowUpDate) : "-"),
      },
      {
        key: "priority",
        label: "Priority",
        render: (row) => <Badge variant={PRIORITY_VARIANT[row.priority]}>{row.priority}</Badge>,
      },
      {
        key: "status",
        label: "Status",
        render: (row) => <Badge variant={STATUS_VARIANT[row.status]}>{row.status}</Badge>,
      },
      {
        key: "latestUpdate",
        label: "Latest Update",
        render: (row) => (
          <span className="line-clamp-1 block max-w-xs text-ink-muted">
            {row.comments?.[0]?.text || "No updates yet"}
          </span>
        ),
      },
      { key: "createdAt", label: "Created", render: (row) => formatDate(row.createdAt) },
      { key: "updatedAt", label: "Last Update", render: (row) => formatDate(row.updatedAt) },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currentUser?.id],
  );

  return (
    <section className="mt-4 rounded-lg border border-border bg-surface">
      <div className="p-4">
        <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Select size="sm" placeholder="" options={STATUS_FILTERS} value={status} onChange={changeFilter(setStatus)} />
          <Select size="sm" placeholder="" options={TYPE_FILTERS} value={type} onChange={changeFilter(setType)} />
          <Select size="sm" placeholder="" options={LINK_FILTERS} value={link} onChange={changeFilter(setLink)} />
          <Select size="sm" placeholder="" options={DUE_FILTERS} value={due} onChange={changeFilter(setDue)} />
          <Button
            size="sm"
            variant="outline"
            loading={isExporting}
            disabled={isLoading || pagination.total === 0}
            leftIcon={<Download size={16} />}
            title="Download the filtered tasks with all their updates as an Excel file"
            onClick={handleExport}
          >
            Export
          </Button>
        </div>

        <DataTable
          columns={columns}
          data={tasks}
          keyField="id"
          searchable
          searchPlaceholder="Search by title, person, account or lead..."
          pageSize={limit}
          pageSizeOptions={[10, 25, 50, 100]}
          serverPagination
          totalItems={pagination.total}
          currentPage={page}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setLimit(size);
            setPage(1);
          }}
          onSearchChange={(value) => {
            setSearch(value);
            setPage(1);
          }}
          searchDebounceMs={350}
          bodyHeight="55vh"
          onRowClick={openDetails}
          emptyTitle={isLoading ? "Loading..." : "No Tasks"}
          emptyMessage={
            isLoading ? "Fetching tasks..." : (
              <>
                Nothing here yet.{" "}
                <button type="button" className="text-primary-600 hover:underline" onClick={onNewTask}>
                  Create a task
                </button>
              </>
            )
          }
          renderActions={(row) => (
            <Button variant="ghost" size="sm" title="Open task" onClick={() => openDetails(row)}>
              <Pencil size={16} />
            </Button>
          )}
        />
      </div>

      {modals}
    </section>
  );
}

export default function Tasks() {
  const { can } = useAuth();
  const [searchParams] = useSearchParams();

  const isLeader = can("ASSIGN_TASK");
  const [createKey, setCreateKey] = useState(0);

  // Header "New Task" button: its own form instance, then bump the tables.
  const { openCreate, modals } = useTaskModals({ onChanged: () => setCreateKey((key) => key + 1) });

  const initialFilters = {
    status: searchParams.get("status") || "",
    due: searchParams.get("due") || "",
    assigneeId: searchParams.get("assigneeId") || "",
  };

  const requestedTab = searchParams.get("tab");
  const defaultTab = isLeader && requestedTab === "team" ? "team" : "mine";

  const tabs = [
    {
      id: "mine",
      label: "My Tasks",
      icon: ClipboardList,
      content: <TaskTable scope="mine" refreshSignal={createKey} initialFilters={initialFilters} onNewTask={openCreate} />,
    },
  ];

  if (isLeader) {
    tabs.push({
      id: "team",
      label: "Team Tasks",
      icon: Users,
      content: <TaskTable scope="team" refreshSignal={createKey} initialFilters={initialFilters} onNewTask={openCreate} />,
    });
  }

  return (
    <div className="tasks-page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Tasks</h1>
          <p className="page-subtitle">
            {isLeader
              ? "Create tasks for yourself or assign them to your team, and follow every update."
              : "Create tasks for yourself and track the ones your manager assigns you."}
          </p>
        </div>

        <div className="page-header-actions">
          <Button
            size="sm"
            variant="outline"
            leftIcon={<PhoneCall size={16} />}
            onClick={() => openCreate("FOLLOW_UP")}
          >
            New Follow-up
          </Button>

          <Button size="sm" leftIcon={<Plus size={16} />} onClick={() => openCreate("TASK")}>
            New Task
          </Button>
        </div>
      </div>

      <Tabs tabs={tabs} defaultTabId={defaultTab} />

      {modals}
    </div>
  );
}