import prisma from "../config/db.js";
import asyncHandler from "../utils/asyncHandler.js";

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

/**
 * Who may see whose activity - same reporting lines as leads / accounts / tasks:
 *   superAdmin -> everything
 *   admin      -> the whole department
 *   manager    -> themselves + their direct employees
 *   employee   -> only their own actions
 */
async function buildActivityScopeWhere(user) {
  if (user.role === "superAdmin") return {};

  if (!user.departmentId) return { id: "__NO_DEPARTMENT__" };

  const department = { departmentId: user.departmentId };

  if (user.role === "admin") return department;

  if (user.role === "manager") {
    const employees = await prisma.user.findMany({
      where: { managerId: user.id, departmentId: user.departmentId },
      select: { id: true },
    });

    return { ...department, actorId: { in: [user.id, ...employees.map((employee) => employee.id)] } };
  }

  return { ...department, actorId: user.id };
}

export const listActivity = asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || DEFAULT_LIMIT, 1), MAX_LIMIT);

  const activities = await prisma.activity.findMany({
    where: await buildActivityScopeWhere(req.user),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit,
    include: { actor: { select: { id: true, name: true } } },
  });

  res.json(activities);
});
