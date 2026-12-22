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
} from "lucide-react";
import { useNavigate } from "react-router-dom";

import Button from "../../components/ui/Button";
import Badge from "../../components/ui/Badge";
import StatCard from "./Statcard";
import RecentActivityWidget from "./Recentactivitywidget";
import TeamTaskSummary from "./TeamTaskSummary";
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

  // Bumped whenever a task changes, so the calendar and team summary refetch.
  const [refreshKey, setRefreshKey] = useState(0);

  const isLeader = can("ASSIGN_TASK");
  const visibleEmployees = getVisibleEmployees(currentUser);

  const loadMyTasks = useCallback(async () => {
    try {
      // My open tasks, soonest due first; two 1-row queries give the stat counts.
      const [open, today] = await Promise.all([
        tasksApi.list({ scope: "mine", status: "open", sort: "due", limit: MY_TASKS_LIMIT }),
        tasksApi.list({ scope: "mine", due: "today", limit: 1 }),
      ]);

      setMyTasks(open?.data || []);
      setOpenCount(open?.pagination?.total || 0);
      setDueTodayCount(today?.pagination?.total || 0);
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to load your tasks.");
    } finally {
      setIsLoadingTasks(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleTasksChanged = useCallback(() => {
    loadMyTasks();
    setRefreshKey((key) => key + 1);
  }, [loadMyTasks]);

  const { openCreate, openDetails, modals } = useTaskModals({ onChanged: handleTasksChanged });

  useEffect(() => {
    loadMyTasks();

    accountsApi
      .count()
      .then((data) => setAccounts(data.count))
      .catch((error) => console.error("Failed to load accounts count:", error));
  }, [loadMyTasks]);

  async function handleToggle(task) {
    // Completing a follow-up needs an outcome remark - handled in the details modal.
    if (isFollowUp(task) && task.status !== "Completed") {
      openDetails(task);
      return;
    }

    try {
      await tasksApi.update(task.id, {
        status: task.status === "Completed" ? "Pending" : "Completed",
      });
      handleTasksChanged();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Could not update the task.");
    }
  }

  return (
    <div className="min-w-0 space-y-4">
      {/* HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-primary-600">Dashboard</h1>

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
          label={currentUser?.role === "admin" ? "Employees" : "Your Team"}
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

      {/* TEAM TASK SUMMARY + MY TASKS */}
      <div
        className={`grid min-w-0 grid-cols-1 gap-4 ${
          isLeader ? "xl:grid-cols-2" : "grid-cols-1"
        }`}
      >
        {/* TEAM TASK OVERVIEW (manager / admin) */}
        {isLeader && (
          <div className="min-w-0">
            <TeamTaskSummary refreshKey={refreshKey} />
          </div>
        )}

        {/* MY TASKS */}
        <div className="min-w-0 overflow-hidden rounded-lg border border-border bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
            <div className="flex min-w-0 items-center gap-2">
              <ClipboardList size={17} className="shrink-0 text-primary-600" />
              <h2 className="font-semibold text-ink">My Tasks</h2>
            </div>

            <div className="ml-auto flex shrink-0 items-center gap-3">
              <Button size="sm" leftIcon={<Plus size={16} />} onClick={() => openCreate("TASK")}>
                New Task
              </Button>

              <Button variant="link" onClick={() => navigate("/tasks")}>
                View all
              </Button>
            </div>
          </div>

          {isLoadingTasks ? (
            <div className="px-5 py-8 text-center text-sm text-ink-muted">Loading tasks...</div>
          ) : myTasks.length === 0 ? (
            <div className="px-5 py-8 text-center">
              <p className="text-sm text-ink-muted">You have no open tasks. 🎉</p>
              <Button size="sm" className="mt-3" onClick={() => openCreate("TASK")}>
                Add Task
              </Button>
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
        </div>
      </div>

      {/* CALENDAR + RECENT ACTIVITY */}
      <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          <CalendarWidget refreshKey={refreshKey} />
        </div>

        <div className="min-w-0 overflow-hidden rounded-lg border border-border bg-surface p-5">
          <div className="mb-4 flex items-center gap-2">
            <Activity size={17} className="shrink-0 text-primary-600" />
            <h2 className="font-semibold text-ink">Recent Activity</h2>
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
        overdue ? "border-red-200 bg-red-50" : "border-border"
      }`}
    >
      <button
        type="button"
        className="mt-0.5 shrink-0"
        onClick={() => onToggle(task)}
        title={completed ? "Mark as pending" : "Mark as completed"}
      >
        {completed ? (
          <CheckCircle2 size={19} className="text-success-500" />
        ) : (
          <Circle size={19} className="text-ink-faint hover:text-primary-500" />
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
              completed ? "text-ink-faint line-through" : "text-ink"
            }`}
          >
            {task.title}
          </h3>

          <TaskBadges task={task} />
        </div>

        <div className="mt-2 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-muted">
          {link && (
            <span className="inline-flex items-center gap-1">
              {link.type === "account" ? <Building2 size={12} /> : <UserRound size={12} />}
              {link.name}
            </span>
          )}

          {task.taskKind === "task" && <span>By: {task.assignedBy?.name || "-"}</span>}

          <span className={overdue ? "font-semibold text-red-600" : ""}>
            Due: {toDateInputValue(task.dueDate) || "-"}
            {overdue && " (Overdue)"}
          </span>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          {task.priority && (
            <Badge size="sm" variant={PRIORITY_VARIANT[task.priority]} dot>
              {task.priority}
            </Badge>
          )}

          <Badge size="sm" variant={STATUS_VARIANT[task.status]} dot>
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
