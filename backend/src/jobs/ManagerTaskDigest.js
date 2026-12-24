import prisma from "../config/db.js";
import { sendManagerTaskDigestEmail } from "../services/Emailservice/Mailservice.js";
import { buildTeamDigest, getDigestWindow } from "../utils/taskDigest.js";

const KIND = "MANAGER_TASK_DIGEST";

/** Tasks that matter for the digest: still open, or finished inside today's window. */
async function loadTasks(employeeIds, window) {
  return prisma.assignedTask.findMany({
    where: {
      assigneeId: { in: employeeIds },
      OR: [
        { status: { not: "Completed" } },
        { status: "Completed", completedAt: { gte: window.completedFrom, lt: window.completedTo } },
      ],
    },
    select: {
      assigneeId: true,
      status: true,
      type: true,
      title: true,
      description: true,
      dueDate: true,
      createdAt: true,
      completedAt: true,
      account: { select: { customerName: true } },
      lead: { select: { customerName: true } },
    },
    orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
  });
}

async function loadReports(managerIds) {
  const reports = await prisma.user.findMany({
    where: { managerId: { in: managerIds }, status: "Active" },
    select: { id: true, name: true, managerId: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });

  const byManager = new Map();
  for (const report of reports) {
    if (!byManager.has(report.managerId)) byManager.set(report.managerId, []);
    byManager.get(report.managerId).push(report);
  }
  return byManager;
}

/** Builds and sends one manager's digest. Returns "sent" | "skipped". */
async function sendForManager(manager, employees, window, { force = false } = {}) {
  const tasks = await loadTasks(
    employees.map((employee) => employee.id),
    window,
  );
  const digest = buildTeamDigest(employees, tasks, window);

  if (digest.isEmpty && !force) return "skipped";

  await sendManagerTaskDigestEmail({
    to: manager.email,
    departmentId: manager.departmentId,
    managerName: manager.name,
    digest,
    window,
  });

  return "sent";
}

/**
 * Scheduled job: every active manager with direct reports gets one email per
 * day. A unique (user, kind, day) row is claimed BEFORE sending, so running
 * several server processes (PM2 cluster) or a restart can't double-send; a
 * failed send releases the claim.
 */
export async function runManagerTaskDigestJob(now = new Date()) {
  const window = getDigestWindow(now);

  const managers = await prisma.user.findMany({
    where: { role: "manager", status: "Active", email: { not: "" } },
    select: { id: true, name: true, email: true, departmentId: true },
  });

  if (managers.length === 0) return { sent: 0, skipped: 0, failed: 0 };

  const reports = await loadReports(managers.map((manager) => manager.id));
  const result = { sent: 0, skipped: 0, failed: 0 };

  for (const manager of managers) {
    const employees = reports.get(manager.id);
    if (!employees?.length) {
      result.skipped += 1;
      continue;
    }

    let claimed = false;

    try {
      await prisma.emailDigestLog.create({ data: { userId: manager.id, kind: KIND, dateKey: window.dateKey } });
      claimed = true;
    } catch (err) {
      if (err.code === "P2002") {
        result.skipped += 1; // already sent today
        continue;
      }
      console.error(`Task digest: could not claim ${manager.email}:`, err.message);
      result.failed += 1;
      continue;
    }

    try {
      const outcome = await sendForManager(manager, employees, window);

      if (outcome === "sent") {
        result.sent += 1;
      } else {
        result.skipped += 1;
        // nothing to report today: free the claim so a later run can still send
        await prisma.emailDigestLog.deleteMany({ where: { userId: manager.id, kind: KIND, dateKey: window.dateKey } });
      }
    } catch (err) {
      result.failed += 1;
      console.error(`Task digest failed for ${manager.email}:`, err.message);

      if (claimed) {
        await prisma.emailDigestLog
          .deleteMany({ where: { userId: manager.id, kind: KIND, dateKey: window.dateKey } })
          .catch(() => {});
      }
    }
  }

  console.log(`Manager task digest: ${result.sent} sent, ${result.skipped} skipped, ${result.failed} failed.`);
  return result;
}

/** Sends the digest to one manager right now (used by the "send me a preview" endpoint). */
export async function sendTaskDigestNow(manager) {
  const window = getDigestWindow();
  const reports = await loadReports([manager.id]);
  const employees = reports.get(manager.id);

  if (!employees?.length) return { sent: false, reason: "No active employees report to you." };

  await sendForManager(manager, employees, window, { force: true });
  return { sent: true };
}