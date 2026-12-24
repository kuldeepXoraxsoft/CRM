import { useCallback, useEffect, useState } from "react";
import {
  Users,
  Briefcase,
  Plus,
  ListChecks,
  Activity,
  ClipboardList,
  CalendarClock,
  CheckCircle2,
  Circle,
  Building2,
  UserRound,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

import Button from "../../components/ui/Button";
import Badge from "../../components/ui/Badge";
import StatCard from "./Statcard";
import RecentActivityWidget from "./Recentactivitywidget";
import TeamTaskSummary from "./TeamTaskSummary";
import FollowUpsDueWidget from "./FollowUpsDueWidget";
import CalendarWidget from "../../components/calendar/CalendarWidget";
import useTaskModals from "../../components/tasks/useTaskModals";
import TaskBadges from "../../components/tasks/TaskBadges";

import { tasksApi } from "../../api/Tasksapi";
import { accountsApi } from "../../api/Accountsapi";

import {
  PRIORITY_VARIANT,
  STATUS_VARIANT,
  getTaskLink,
  isFollowUp,
  isTaskOverdue,
} from "../../data/Taskdata";

import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/toastContext";
import { useEmployees } from "../../hooks/useEmployees";

import { toDateInputValue } from "../../utils/formateDate";

const MY_TASKS_LIMIT = 8;

const TASK_FILTERS = [
  { label: "All", value: "" },
  { label: "Pending", value: "Pending" },
  { label: "In Progress", value: "In Progress" },
  { label: "Completed", value: "Completed" },
];

/* --------------------------------
   DASHBOARD
-------------------------------- */

export default function Dashboard() {
  const { currentUser, can } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { getVisibleEmployees } = useEmployees();

  const [accounts, setAccounts] = useState(0);

  const [myTasks, setMyTasks] = useState([]);
  const [openCount, setOpenCount] = useState(0);
  const [dueTodayCount, setDueTodayCount] = useState(0);

  const [isLoadingTasks, setIsLoadingTasks] = useState(true);

  // Employee selected from Team Tasks Overview.
  const [selectedEmployee, setSelectedEmployee] = useState(null);

  // Task filters and pagination.
  const [selectedStatus, setSelectedStatus] = useState("");
  const [page, setPage] = useState(1);
  const [totalTasks, setTotalTasks] = useState(0);

  // Refreshes task list, team summary, follow-ups due and calendar.
  const [refreshKey, setRefreshKey] = useState(0);

  const isLeader = can("ASSIGN_TASK");
  const visibleEmployees = getVisibleEmployees(currentUser);

  /* --------------------------------
     LOAD TASK LIST
  -------------------------------- */

  useEffect(() => {
    let cancelled = false;

    const loadTasks = async () => {
      setIsLoadingTasks(true);

      try {
        const filters = {
          page,
          limit: MY_TASKS_LIMIT,
        };

        if (selectedEmployee?.userId) {
          filters.assigneeId = selectedEmployee.userId;
        } else {
          filters.scope = "mine";
        }

        if (selectedStatus) {
          filters.status = selectedStatus;
        }

        const response = await tasksApi.list(filters);

        if (cancelled) return;

        setMyTasks(response?.data || []);
        setTotalTasks(response?.pagination?.total ?? 0);
      } catch (error) {
        if (!cancelled) {
          toast.error(
            error?.response?.data?.message ||
              "Failed to load tasks."
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoadingTasks(false);
        }
      }
    };

    loadTasks();

    return () => {
      cancelled = true;
    };
  }, [
    page,
    selectedStatus,
    selectedEmployee?.userId,
    refreshKey,
  ]);

  /* --------------------------------
     LOAD DASHBOARD COUNTS
  -------------------------------- */

  const loadTaskStats = useCallback(async () => {
    try {
      const [open, today] = await Promise.all([
        tasksApi.list({
          scope: "mine",
          status: "open",
          sort: "due",
          limit: 1,
        }),
        tasksApi.list({
          scope: "mine",
          due: "today",
          limit: 1,
        }),
      ]);

      setOpenCount(open?.pagination?.total || 0);
      setDueTodayCount(today?.pagination?.total || 0);
    } catch (error) {
      console.error("Failed to load task statistics:", error);
    }
  }, []);

  useEffect(() => {
    loadTaskStats();

    accountsApi
      .count()
      .then((data) => setAccounts(data.count))
      .catch((error) =>
        console.error("Failed to load accounts count:", error)
      );
  }, [loadTaskStats]);

  /* --------------------------------
     TASK REFRESH
  -------------------------------- */

  const handleTasksChanged = useCallback(() => {
    setRefreshKey((key) => key + 1);
    loadTaskStats();
  }, [loadTaskStats]);

  const {
    openCreate,
    openDetails,
    modals,
  } = useTaskModals({
    onChanged: handleTasksChanged,
  });

  /* --------------------------------
     EMPLOYEE SELECTION
  -------------------------------- */

  const handleEmployeeSelect = (employee) => {
    setSelectedEmployee(employee);
    setPage(1);
    setSelectedStatus("");
  };

  const handleStatusChange = (status) => {
    setSelectedStatus(status);
    setPage(1);
  };

  const clearEmployeeSelection = () => {
    setSelectedEmployee(null);
    setSelectedStatus("");
    setPage(1);
  };

  /* --------------------------------
     PAGINATION
  -------------------------------- */

  const totalPages = Math.max(
    1,
    Math.ceil(totalTasks / MY_TASKS_LIMIT)
  );

  const hasNextPage =
    totalTasks > 0
      ? page < totalPages
      : myTasks.length === MY_TASKS_LIMIT;

  /* --------------------------------
     TOGGLE TASK
  -------------------------------- */

  async function handleToggle(task) {
    if (
      isFollowUp(task) &&
      task.status !== "Completed"
    ) {
      openDetails(task);
      return;
    }

    try {
      await tasksApi.update(task.id, {
        status:
          task.status === "Completed"
            ? "Pending"
            : "Completed",
      });

      handleTasksChanged();
    } catch (error) {
      toast.error(
        error?.response?.data?.message ||
          "Could not update the task."
      );
    }
  }

  /* --------------------------------
     RENDER
  -------------------------------- */

  return (
    <div className="min-w-0 space-y-4">

      {/* HEADER */}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-primary-600">
            Dashboard
          </h1>

          <p className="mt-1 break-words text-xs text-ink-muted">
            Welcome back, {currentUser?.name} 👋
          </p>
        </div>
      </div>

      {/* STATS */}

      <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">

        <StatCard
          label="Accounts"
          value={String(accounts)}
          icon={<Briefcase size={18} />}
          onClick={() => navigate("/accounts")}
        />

        <StatCard
          label={
            currentUser?.role === "admin"
              ? "Employees"
              : "Your Team"
          }
          value={String(visibleEmployees.length)}
          icon={<Users size={18} />}
          onClick={() => navigate("/employees")}
        />

        <StatCard
          label="My Open Tasks"
          value={String(openCount)}
          icon={<ListChecks size={18} />}
          onClick={() => navigate("/tasks")}
        />

        <StatCard
          label="Due Today"
          value={String(dueTodayCount)}
          icon={<CalendarClock size={18} />}
          onClick={() => navigate("/tasks?due=today")}
        />

      </div>

      {/* FOLLOW-UPS DUE TODAY / OVERDUE (leads + live accounts) */}

      <FollowUpsDueWidget refreshKey={refreshKey} />

      {/* TEAM TASK SUMMARY + TASK BOX */}

      <div
        className={`grid min-w-0 grid-cols-1 gap-4 ${
          isLeader ? "xl:grid-cols-2" : "grid-cols-1"
        }`}
      >

        {/* TEAM TASK OVERVIEW */}

        {isLeader && (
          <div className="min-w-0">

            <TeamTaskSummary
              refreshKey={refreshKey}
              selectedEmployeeId={
                selectedEmployee?.userId || null
              }
              onSelectEmployee={handleEmployeeSelect}
            />

          </div>
        )}

        {/* TASK BOX */}

        <div className="min-w-0 overflow-hidden rounded-lg border border-border bg-surface">

          {/* TASK BOX HEADER */}

          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">

            <div className="flex min-w-0 items-center gap-2">

              <ClipboardList
                size={17}
                className="shrink-0 text-primary-600"
              />

              <div className="min-w-0">

                <h2 className="font-semibold text-ink">
                  {selectedEmployee
                    ? `${selectedEmployee.name}'s Tasks`
                    : "My Tasks"}
                </h2>

                {selectedEmployee && (
                  <p className="text-xs text-ink-muted">
                    Employee task overview
                  </p>
                )}

              </div>

            </div>

            <div className="ml-auto flex shrink-0 items-center gap-2">

              {selectedEmployee && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={clearEmployeeSelection}
                >
                  My Tasks
                </Button>
              )}

              {!selectedEmployee && (
                <Button
                  size="sm"
                  leftIcon={<Plus size={16} />}
                  onClick={() => openCreate("TASK")}
                >
                  New Task
                </Button>
              )}

              <Button
                variant="link"
                onClick={() => navigate("/tasks")}
              >
                View all
              </Button>

            </div>

          </div>

          {/* STATUS FILTERS */}

          <div className="flex flex-wrap gap-2 border-b border-border px-4 py-3 sm:px-5">

            {TASK_FILTERS.map((filter) => {
              const active =
                selectedStatus === filter.value;

              return (
                <button
                  key={filter.label}
                  type="button"
                  onClick={() =>
                    handleStatusChange(filter.value)
                  }
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? "border-primary-600 bg-primary-600 text-white"
                      : "border-border bg-surface text-ink-muted hover:bg-canvas"
                  }`}
                >
                  {filter.label}
                </button>
              );
            })}

          </div>

          {/* TASK LIST */}

          {isLoadingTasks ? (

            <div className="px-5 py-8 text-center text-sm text-ink-muted">
              Loading tasks...
            </div>

          ) : myTasks.length === 0 ? (

            <div className="px-5 py-8 text-center">

              <p className="text-sm text-ink-muted">
                {selectedEmployee
                  ? "No tasks found for this employee."
                  : selectedStatus
                    ? `No ${selectedStatus.toLowerCase()} tasks found.`
                    : "You have no tasks. 🎉"}
              </p>

              {!selectedEmployee && (
                <Button
                  size="sm"
                  className="mt-3"
                  onClick={() => openCreate("TASK")}
                >
                  Add Task
                </Button>
              )}

            </div>

          ) : (

            <div className="max-h-[430px] min-w-0 overflow-y-auto">

              {myTasks.map((task) => (
                <DashboardTaskRow
                  key={task.id}
                  task={task}
                  onOpen={openDetails}
                  onToggle={handleToggle}
                />
              ))}

            </div>

          )}

          {/* PAGINATION */}

          {!isLoadingTasks && myTasks.length > 0 && (

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 sm:px-5">

              <p className="text-xs text-ink-muted">
                Showing{" "}
                {(page - 1) * MY_TASKS_LIMIT + 1}
                {" - "}
                {(page - 1) * MY_TASKS_LIMIT +
                  myTasks.length}
                {totalTasks > 0 && (
                  <> of {totalTasks} tasks</>
                )}
              </p>

              <div className="flex items-center gap-2">

                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  leftIcon={<ChevronLeft size={15} />}
                  onClick={() =>
                    setPage((p) => Math.max(1, p - 1))
                  }
                >
                  Previous
                </Button>

                <span className="min-w-12 text-center text-xs text-ink-muted">
                  {page}
                  {totalTasks > 0 && ` / ${totalPages}`}
                </span>

                <Button
                  size="sm"
                  variant="outline"
                  disabled={!hasNextPage}
                  rightIcon={<ChevronRight size={15} />}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>

              </div>

            </div>

          )}

        </div>

      </div>

      {/* CALENDAR + RECENT ACTIVITY */}

      <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-3">

        <div className="min-w-0 xl:col-span-2">
          <CalendarWidget refreshKey={refreshKey} />
        </div>

        <div className="min-w-0 overflow-hidden rounded-lg border border-border bg-surface p-5">

          <div className="mb-4 flex items-center gap-2">

            <Activity
              size={17}
              className="shrink-0 text-primary-600"
            />

            <h2 className="font-semibold text-ink">
              Recent Activity
            </h2>

          </div>

          <RecentActivityWidget />

        </div>

      </div>

      {modals}

    </div>
  );
}

/* --------------------------------
   TASK ROW
-------------------------------- */

function DashboardTaskRow({ task, onOpen, onToggle }) {
  const completed = task.status === "Completed";
  const overdue = isTaskOverdue(task);
  const link = getTaskLink(task);
  const latestUpdate = task.comments?.[0];

  return (
    <div
      className={`flex min-w-0 items-start gap-3 border-b px-4 py-4 last:border-b-0 sm:px-5 ${
        overdue
          ? "border-red-200 bg-red-50"
          : "border-border"
      }`}
    >

      <button
        type="button"
        className="mt-0.5 shrink-0"
        onClick={() => onToggle(task)}
        title={
          completed
            ? "Mark as pending"
            : "Mark as completed"
        }
      >
        {completed ? (
          <CheckCircle2
            size={19}
            className="text-success-500"
          />
        ) : (
          <Circle
            size={19}
            className="text-ink-faint hover:text-primary-500"
          />
        )}
      </button>

      <button
        type="button"
        onClick={() => onOpen(task)}
        className="min-w-0 flex-1 text-left"
      >

        <div className="flex flex-wrap items-center gap-2">

          <h3
            className={`break-words [overflow-wrap:anywhere] text-sm font-semibold ${
              completed
                ? "text-ink-faint line-through"
                : "text-ink"
            }`}
          >
            {task.title}
          </h3>

          <TaskBadges task={task} />

        </div>

        <div className="mt-2 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-muted">

          {link && (
            <span className="inline-flex items-center gap-1">

              {link.type === "account" ? (
                <Building2 size={12} />
              ) : (
                <UserRound size={12} />
              )}

              {link.name}

            </span>
          )}

          {task.taskKind === "task" && (
            <span>
              By: {task.assignedBy?.name || "-"}
            </span>
          )}

          <span
            className={
              overdue ? "font-semibold text-red-600" : ""
            }
          >
            Due: {toDateInputValue(task.dueDate) || "-"}
            {overdue && " (Overdue)"}
          </span>

        </div>

        <div className="mt-2 flex flex-wrap items-center gap-2">

          {task.priority && (
            <Badge
              size="sm"
              variant={PRIORITY_VARIANT[task.priority]}
              dot
            >
              {task.priority}
            </Badge>
          )}

          <Badge
            size="sm"
            variant={STATUS_VARIANT[task.status]}
            dot
          >
            {task.status}
          </Badge>

        </div>

        {latestUpdate && (
          <div className="mt-2 min-w-0 rounded-md bg-canvas p-2.5">

            <p className="text-[11px] font-semibold text-primary-600">
              {latestUpdate.author?.name || "Unknown User"}
            </p>

            <p className="mt-0.5 line-clamp-2 break-words text-xs text-ink-muted">
              {latestUpdate.text}
            </p>

          </div>
        )}

      </button>

    </div>
  );
}