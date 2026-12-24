import prisma from "../config/db.js";
import ApiError from "../utils/ApiError.js";
import asyncHandler from "../utils/asyncHandler.js";
import { logActivity } from "../utils/activityLogger.js";
import { notifyTaskStakeholders } from "../helpers/taskNotificationHelper.js";
import {
  buildLeadAccountScopeWhere,
  buildTaskScopeWhere,
  buildTaskUserScopeWhere,
} from "../utils/scope.js";
import { getPagination } from "../utils/pagination.js";
import { getTodayBounds } from "../utils/dateRange.js";
import { hasPermission } from "../constants/permissions.js";
import { TASK_PRIORITIES, TASK_STATUSES, TASK_TYPES } from "../constants/allowedValues.js";
import { applyFollowUpToEntity } from "../services/followUpService.js";
import { sendTaskDigestNow } from "../jobs/ManagerTaskDigest.js";

const DONE_STATUS = "Completed";
const FOLLOW_UP = "FOLLOW_UP";
const TIMELINE_PAGE_SIZE = 10;

const PERSON_SELECT = { id: true, name: true, departmentId: true };
const LINK_INCLUDE = {
  account: { select: { id: true, customerName: true } },
  lead: { select: { id: true, customerName: true } },
};
const COMMENT_INCLUDE = { author: { select: { id: true, name: true } } };

// Full task (detail view, timeline): every comment, oldest first.
const TASK_INCLUDE = {
  assignee: { select: PERSON_SELECT },
  assignedBy: { select: PERSON_SELECT },
  ...LINK_INCLUDE,
  comments: { include: COMMENT_INCLUDE, orderBy: { createdAt: "asc" } },
};

// List view: only the latest update, plus a count - keeps big lists light.
const LIST_INCLUDE = {
  assignee: { select: PERSON_SELECT },
  assignedBy: { select: PERSON_SELECT },
  ...LINK_INCLUDE,
  comments: { include: COMMENT_INCLUDE, orderBy: { createdAt: "desc" }, take: 1 },
  _count: { select: { comments: true } },
};

/* -----------------------------
    HELPERS
----------------------------- */

// A task the assignee made for themselves is a "todo"; one somebody else
// assigned is a "task". Derived, never stored, so it can't drift.
const withKind = (task) => ({
  ...task,
  taskKind: task.assigneeId === task.assignedById ? "todo" : "task",
});

const isLeadership = (user) => hasPermission(user.role, "ASSIGN_TASK");

// `query` is spread into findFirst, so callers can pass { include } or { select }.
async function getScopedTask(taskId, currentUser, query = { include: TASK_INCLUDE }) {
  const scopeWhere = await buildTaskScopeWhere(currentUser);

  return prisma.assignedTask.findFirst({
    where: { AND: [{ id: taskId }, scopeWhere] },
    ...query,
  });
}

function parseDueDate(value) {
  if (value === undefined) return undefined; // not provided -> leave untouched
  if (value === null || value === "") return null;

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new ApiError(400, "Due date is invalid.");
  }
  return date;
}

function assertPriority(priority) {
  if (priority !== undefined && !TASK_PRIORITIES.includes(priority)) {
    throw new ApiError(400, `Priority must be one of: ${TASK_PRIORITIES.join(", ")}.`);
  }
}

function assertType(type) {
  if (!TASK_TYPES.includes(type)) {
    throw new ApiError(400, `Type must be one of: ${TASK_TYPES.join(", ")}.`);
  }
}

function assertStatus(status) {
  if (status !== undefined && !TASK_STATUSES.includes(status)) {
    throw new ApiError(400, `Status must be one of: ${TASK_STATUSES.join(", ")}.`);
  }
}

/**
 * Validates the optional account / lead link. The caller must be able to see
 * the record themselves. Returns { accountId, leadId } (nulls when unlinked).
 */
async function resolveLink({ accountId, leadId }, currentUser) {
  if (accountId && leadId) {
    throw new ApiError(400, "A task can be linked to an account or a lead, not both.");
  }

  const scope = await buildLeadAccountScopeWhere(currentUser);

  if (accountId) {
    const account = await prisma.account.findFirst({
      where: { id: accountId, ...scope },
      select: { id: true },
    });
    if (!account) throw new ApiError(400, "Selected account was not found or is not accessible.");
    return { accountId: account.id, leadId: null };
  }

  if (leadId) {
    const lead = await prisma.lead.findFirst({
      where: { id: leadId, ...scope },
      select: { id: true },
    });
    if (!lead) throw new ApiError(400, "Selected lead was not found or is not accessible.");
    return { accountId: null, leadId: lead.id };
  }

  return { accountId: null, leadId: null };
}

/**
 * Who may this user give a task to?
 *   employee   -> themselves only
 *   manager    -> themselves or their direct employees
 *   admin      -> anyone in their department
 *   superAdmin -> anyone
 */
async function resolveAssignee(currentUser, assigneeId) {
  const targetId = assigneeId || currentUser.id;

  if (targetId === currentUser.id) {
    return { id: currentUser.id, name: currentUser.name };
  }

  if (!isLeadership(currentUser)) {
    throw new ApiError(403, "You can only create tasks for yourself.");
  }

  const assignee = await prisma.user.findUnique({
    where: { id: targetId },
    select: { id: true, name: true, status: true, departmentId: true, managerId: true },
  });

  if (!assignee) throw new ApiError(404, "Assignee not found.");

  if (assignee.status !== "Active") {
    throw new ApiError(400, "You cannot assign a task to an inactive user.");
  }

  if (currentUser.role !== "superAdmin" && assignee.departmentId !== currentUser.departmentId) {
    throw new ApiError(403, "You cannot assign a task to a user from another department.");
  }

  if (currentUser.role === "manager" && assignee.managerId !== currentUser.id) {
    throw new ApiError(403, "You can only assign tasks to yourself or your direct employees.");
  }

  return assignee;
}

/* -----------------------------
    LIST / DETAIL
----------------------------- */

export const listTasks = asyncHandler(async (req, res) => {
  const scopeWhere = await buildTaskScopeWhere(req.user);
  const { page, limit, skip } = getPagination(req);
  const { search, scope, status, assigneeId, accountId, leadId, link, due, sort, type } = req.query;

  const filters = [scopeWhere];

  if (scope === "mine") filters.push({ assigneeId: req.user.id });
  if (type) {
    assertType(type);
    filters.push({ type });
  }
  if (assigneeId) filters.push({ assigneeId });
  if (accountId) filters.push({ accountId });
  if (leadId) filters.push({ leadId });

  if (link === "general") filters.push({ accountId: null, leadId: null });
  if (link === "account") filters.push({ accountId: { not: null } });
  if (link === "lead") filters.push({ leadId: { not: null } });

  if (status === "open") {
    filters.push({ status: { not: DONE_STATUS } }); // pseudo-status: everything not completed
  } else if (status) {
    assertStatus(status);
    filters.push({ status });
  }

  if (due === "today" || due === "overdue") {
    const { start, end } = getTodayBounds();
    filters.push({ status: { not: DONE_STATUS } });
    filters.push({
      dueDate: due === "today" ? { gte: start, lt: end } : { lt: start },
    });
  }

  const term = search?.trim();
  if (term) {
    filters.push({
      OR: [
        { title: { contains: term, mode: "insensitive" } },
        { description: { contains: term, mode: "insensitive" } },
        { assignee: { name: { contains: term, mode: "insensitive" } } },
        { assignedBy: { name: { contains: term, mode: "insensitive" } } },
        { account: { customerName: { contains: term, mode: "insensitive" } } },
        { lead: { customerName: { contains: term, mode: "insensitive" } } },
      ],
    });
  }

  const where = { AND: filters };

  const orderBy =
    sort === "due"
      ? [{ dueDate: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }]
      : [{ createdAt: "desc" }];

  const [tasks, total] = await prisma.$transaction([
    prisma.assignedTask.findMany({ where, include: LIST_INCLUDE, orderBy, skip, take: limit }),
    prisma.assignedTask.count({ where }),
  ]);

  const totalPages = Math.ceil(total / limit);

  res.json({
    data: tasks.map(withKind),
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    },
  });
});

export const getTask = asyncHandler(async (req, res) => {
  const task = await getScopedTask(req.params.id, req.user);
  if (!task) throw new ApiError(404, "Task not found.");

  res.json(withKind(task));
});

/* -----------------------------
    CREATE
----------------------------- */

export const createTask = asyncHandler(async (req, res) => {
  const {
    title,
    description,
    priority,
    dueDate,
    assigneeId,
    accountId,
    leadId,
    type = "TASK",
  } = req.body;

  if (!title?.trim()) throw new ApiError(400, "Title is required.");
  assertPriority(priority);
  assertType(type);

  const assignee = await resolveAssignee(req.user, assigneeId);
  const link = await resolveLink({ accountId, leadId }, req.user);

  const due = parseDueDate(dueDate) ?? null;

  // A follow-up is just "do this follow-up on <date>" for an account / lead.
  // The NEXT follow-up date is asked when it is completed, not now.
  if (type === FOLLOW_UP) {
    if (!link.accountId && !link.leadId) {
      throw new ApiError(400, "Pick the account or lead this follow-up is for.");
    }
    if (!due) throw new ApiError(400, "Follow-up date is required.");
  }

  const task = await prisma.assignedTask.create({
    data: {
      title: title.trim(),
      description: description?.trim() || null,
      type,
      priority: priority || "Medium",
      dueDate: due,
      assigneeId: assignee.id,
      assignedById: req.user.id,
      ...link,
    },
    include: TASK_INCLUDE,
  });

  // Self-created tasks stay quiet; only tasks given to someone else notify/log.
  if (assignee.id !== req.user.id) {
    await logActivity(
      req.user.id,
      `${req.user.name} assigned "${task.title}" to ${task.assignee.name}`,
      "task",
      req.user.departmentId,
    );

    await notifyTaskStakeholders({
      task,
      actor: req.user,
      type: "TASK_ASSIGNED",
      title: "New task assigned",
      message: `${req.user.name} assigned you "${task.title}"`,
    });
  }

  res.status(201).json(withKind(task));
});

/* -----------------------------
    UPDATE (details, status, reassignment)
----------------------------- */

const DETAIL_FIELDS = ["title", "description", "priority", "dueDate", "accountId", "leadId"];

export const updateTask = asyncHandler(async (req, res) => {
  const existing = await getScopedTask(req.params.id, req.user);
  if (!existing) throw new ApiError(404, "Task not found.");

  const body = req.body;
  const data = {};

  const isAssignee = existing.assigneeId === req.user.id;
  const isCreator = existing.assignedById === req.user.id;

  /* --- status: the assignee, or anyone with leadership rights in scope --- */
  if (body.status !== undefined) {
    assertStatus(body.status);

    if (!isLeadership(req.user) && !isAssignee) {
      throw new ApiError(403, "You can only update the status of tasks assigned to you.");
    }

    data.status = body.status;
  }

  /* --- details: creator, or leadership in scope --- */
  const touchesDetails = DETAIL_FIELDS.some((field) => body[field] !== undefined);

  if (touchesDetails) {
    if (!isLeadership(req.user) && !isCreator) {
      throw new ApiError(403, "Only the person who created this task can edit its details.");
    }

    if (body.title !== undefined) {
      if (!body.title?.trim()) throw new ApiError(400, "Title is required.");
      data.title = body.title.trim();
    }

    if (body.description !== undefined) data.description = body.description?.trim() || null;

    if (body.priority !== undefined) {
      assertPriority(body.priority);
      data.priority = body.priority;
    }

    if (body.dueDate !== undefined) {
      data.dueDate = parseDueDate(body.dueDate);
      if (existing.type === FOLLOW_UP && !data.dueDate) {
        throw new ApiError(400, "A follow-up needs a follow-up date.");
      }
    }

    if (body.accountId !== undefined || body.leadId !== undefined) {
      // Sending either key replaces the whole link (send both empty to unlink).
      const link = await resolveLink(
        { accountId: body.accountId || null, leadId: body.leadId || null },
        req.user,
      );

      if (existing.type === FOLLOW_UP && !link.accountId && !link.leadId) {
        throw new ApiError(400, "A follow-up must stay linked to an account or lead.");
      }

      Object.assign(data, link);
    }
  }

  /* --- reassignment --- */
  let reassigned = false;

  if (body.assigneeId !== undefined && body.assigneeId !== existing.assigneeId) {
    if (!hasPermission(req.user.role, "REASSIGN_TASK")) {
      throw new ApiError(403, "You don't have permission to reassign tasks.");
    }

    const assignee = await resolveAssignee(req.user, body.assigneeId);
    data.assigneeId = assignee.id;
    reassigned = true;
  }

  if (Object.keys(data).length === 0) {
    throw new ApiError(400, "Nothing to update.");
  }

  // Track when a task was finished (drives "completed today" in the team email)
  if (data.status && data.status !== existing.status) {
    if (data.status === DONE_STATUS) data.completedAt = new Date();
    else if (existing.status === DONE_STATUS) data.completedAt = null;
  }

  // Completing a follow-up writes the outcome to the account / lead, so the
  // user must say what happened (same rule as the manual follow-up update).
  const completingFollowUp =
    existing.type === FOLLOW_UP && data.status === DONE_STATUS && existing.status !== DONE_STATUS;

  const remark = body.remark?.trim();

  if (completingFollowUp) {
    if (!remark) throw new ApiError(400, "Add a remark about this follow-up before completing it.");

    const nextDate = parseDueDate(body.nextFollowUpDate);
    if (!nextDate) throw new ApiError(400, "Pick the next follow-up date.");

    data.nextFollowUpDate = nextDate; // kept on the task as a record of what was scheduled
  }

  const task = await prisma.$transaction(async (tx) => {
    const updated = await tx.assignedTask.update({
      where: { id: existing.id },
      data,
      include: TASK_INCLUDE,
    });

    if (!completingFollowUp) return updated;

    // The follow-up date (possibly edited in this same request) moves onto the account / lead.
    await applyFollowUpToEntity(tx, { task: updated, remark });

    // The outcome also lands on the task's own update thread / timeline.
    await tx.taskComment.create({
      data: { text: `Follow-up completed: ${remark}`, taskId: updated.id, authorId: req.user.id },
    });

    return tx.assignedTask.findUnique({ where: { id: updated.id }, include: TASK_INCLUDE });
  });

  if (reassigned) {
    await logActivity(
      req.user.id,
      `${req.user.name} reassigned "${task.title}" to ${task.assignee.name}`,
      "task",
      req.user.departmentId,
    );

    await notifyTaskStakeholders({
      task,
      actor: req.user,
      type: "TASK_ASSIGNED",
      title: "Task reassigned",
      message: `${req.user.name} reassigned "${task.title}" to ${task.assignee.name}`,
      extraUserIds: [existing.assigneeId], // the previous assignee should know too
    });
  }

  if (data.status && data.status !== existing.status) {
    const completed = data.status === DONE_STATUS;

    await notifyTaskStakeholders({
      task,
      actor: req.user,
      type: completed ? "TASK_COMPLETED" : "TASK_UPDATED",
      title: completed ? "Task completed" : "Task status updated",
      message: completed
        ? `${req.user.name} marked "${task.title}" as completed`
        : `${req.user.name} updated "${task.title}" to ${data.status}`,
    });
  }

  res.json(withKind(task));
});

/* -----------------------------
    COMMENTS (updates)
----------------------------- */

export const addTaskComment = asyncHandler(async (req, res) => {
  const text = req.body.text?.trim();
  if (!text) throw new ApiError(400, "Comment text is required.");

  const existing = await getScopedTask(req.params.id, req.user, { select: { id: true } });
  if (!existing) throw new ApiError(404, "Task not found.");

  // Bumping updatedAt moves the task to the top of its account / lead timeline.
  const [, task] = await prisma.$transaction([
    prisma.taskComment.create({
      data: { text, taskId: existing.id, authorId: req.user.id },
    }),
    prisma.assignedTask.update({
      where: { id: existing.id },
      data: { updatedAt: new Date() },
      include: TASK_INCLUDE,
    }),
  ]);

  await notifyTaskStakeholders({
    task,
    actor: req.user,
    type: "COMMENT",
    title: "New update on a task",
    message: `${req.user.name} commented on "${task.title}"`,
  });

  res.status(201).json(withKind(task));
});

/* -----------------------------
    DELETE
----------------------------- */

export const deleteTask = asyncHandler(async (req, res) => {
  const existing = await getScopedTask(req.params.id, req.user, {
    select: { id: true, assignedById: true },
  });
  if (!existing) throw new ApiError(404, "Task not found.");

  if (!isLeadership(req.user) && existing.assignedById !== req.user.id) {
    throw new ApiError(403, "You can only delete tasks you created.");
  }

  await prisma.assignedTask.delete({ where: { id: existing.id } });

  res.status(204).send();
});

/* -----------------------------
    ACCOUNT / LEAD TIMELINE
----------------------------- */

export const getEntityTimeline = asyncHandler(async (req, res) => {
  const { accountId, leadId } = req.query;

  if (!!accountId === !!leadId) {
    throw new ApiError(400, "Provide either accountId or leadId.");
  }

  // The user must be able to open the account / lead itself...
  const entityScope = await buildLeadAccountScopeWhere(req.user);
  const entity = accountId
    ? await prisma.account.findFirst({ where: { id: accountId, ...entityScope }, select: { id: true } })
    : await prisma.lead.findFirst({ where: { id: leadId, ...entityScope }, select: { id: true } });

  if (!entity) throw new ApiError(404, `${accountId ? "Account" : "Lead"} not found.`);

  // ...and only sees the tasks their role allows (employee: own, manager: team).
  const taskScope = await buildTaskScopeWhere(req.user);
  const where = {
    AND: [taskScope, accountId ? { accountId } : { leadId }],
  };

  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const skip = (page - 1) * TIMELINE_PAGE_SIZE;

  const [tasks, total] = await prisma.$transaction([
    prisma.assignedTask.findMany({
      where,
      include: TASK_INCLUDE,
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      skip,
      take: TIMELINE_PAGE_SIZE,
    }),
    prisma.assignedTask.count({ where }),
  ]);

  const totalPages = Math.ceil(total / TIMELINE_PAGE_SIZE);

  res.json({
    data: tasks.map(withKind),
    pagination: {
      page,
      limit: TIMELINE_PAGE_SIZE,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    },
  });
});

/* -----------------------------
    DASHBOARD SUMMARY (manager / admin)
----------------------------- */

export const getTaskSummary = asyncHandler(async (req, res) => {
  const taskScope = await buildTaskScopeWhere(req.user);
  const userScope = await buildTaskUserScopeWhere(req.user);
  const { date, start, end } = getTodayBounds();

  const open = { status: { not: DONE_STATUS } };

  const [users, byStatus, dueToday, overdue] = await Promise.all([
    prisma.user.findMany({
      where: userScope,
      select: { id: true, name: true, role: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    }),

    // assignee x creator x status: enough to split "assigned to" vs "created by self"
    prisma.assignedTask.groupBy({
      by: ["assigneeId", "assignedById", "status", "type"],
      where: taskScope,
      _count: { _all: true },
    }),

    prisma.assignedTask.groupBy({
      by: ["assigneeId"],
      where: { AND: [taskScope, open, { dueDate: { gte: start, lt: end } }] },
      _count: { _all: true },
    }),

    prisma.assignedTask.groupBy({
      by: ["assigneeId"],
      where: { AND: [taskScope, open, { dueDate: { lt: start } }] },
      _count: { _all: true },
    }),
  ]);

  const rows = new Map(
    users.map((user) => [
      user.id,
      {
        userId: user.id,
        name: user.name,
        role: user.role,
        total: 0,
        assignedByOthers: 0, // given to them by a manager / admin
        createdBySelf: 0, //    they made it for themselves
        pending: 0,
        inProgress: 0,
        completed: 0,
        open: 0, //             pending + in progress
        followUps: 0, //        open follow-up tasks
        dueToday: 0, //         open and due today
        overdue: 0, //          open and past due
      },
    ]),
  );

  for (const group of byStatus) {
    const row = rows.get(group.assigneeId);
    if (!row) continue;

    const count = group._count._all;
    row.total += count;

    if (group.assigneeId === group.assignedById) row.createdBySelf += count;
    else row.assignedByOthers += count;

    if (group.status === "Pending") row.pending += count;
    else if (group.status === "In Progress") row.inProgress += count;
    else if (group.status === DONE_STATUS) row.completed += count;

    if (group.status !== DONE_STATUS) {
      row.open += count;
      if (group.type === FOLLOW_UP) row.followUps += count;
    }
  }

  for (const group of dueToday) {
    const row = rows.get(group.assigneeId);
    if (row) row.dueToday = group._count._all;
  }

  for (const group of overdue) {
    const row = rows.get(group.assigneeId);
    if (row) row.overdue = group._count._all;
  }

  const employees = [...rows.values()];

  const totals = employees.reduce(
    (sum, row) => {
      for (const key of [
        "total", "assignedByOthers", "createdBySelf", "pending", "inProgress",
        "completed", "open", "followUps", "dueToday", "overdue",
      ]) {
        sum[key] += row[key];
      }
      return sum;
    },
    {
      total: 0, assignedByOthers: 0, createdBySelf: 0, pending: 0, inProgress: 0,
      completed: 0, open: 0, followUps: 0, dueToday: 0, overdue: 0,
    },
  );

  res.json({ date, totals, employees });
});

/* -----------------------------
    TEAM DIGEST PREVIEW (manager)
----------------------------- */

// Emails the logged-in manager today's team summary right away - handy to
// check the email design / SMTP setup without waiting for the scheduled run.
export const sendTeamDigestPreview = asyncHandler(async (req, res) => {
  if (req.user.role !== "manager") {
    throw new ApiError(403, "Only managers receive the team task summary.");
  }

  if (!req.user.email) throw new ApiError(400, "Your account has no email address.");

  const result = await sendTaskDigestNow({
    id: req.user.id,
    name: req.user.name,
    email: req.user.email,
    departmentId: req.user.departmentId,
  });

  if (!result.sent) throw new ApiError(400, result.reason);

  res.json({ message: `Team summary sent to ${req.user.email}.` });
});