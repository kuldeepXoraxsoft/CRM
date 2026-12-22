import prisma from "../config/db.js";

/**
 * Writes one entry to the Recent Activity feed. Never throws - a failed log
 * must not break the request that triggered it.
 *
 * The feed is filtered by department, so every entry needs one. When a caller
 * leaves `departmentId` out (undefined) it is taken from the actor; pass an
 * explicit `null` only for genuinely department-less (superAdmin) actions.
 *
 * Only log events someone would want to see in a feed (something was created,
 * deleted, converted, assigned or changed state). Not every field edit.
 */
export async function logActivity(actorId, message, type = "general", departmentId) {
  if (!message) return;

  try {
    let resolvedDepartmentId = departmentId;

    if (resolvedDepartmentId === undefined) {
      const actor = actorId
        ? await prisma.user.findUnique({ where: { id: actorId }, select: { departmentId: true } })
        : null;
      resolvedDepartmentId = actor?.departmentId ?? null;
    }

    await prisma.activity.create({
      data: { actorId, message, type, departmentId: resolvedDepartmentId },
    });
  } catch (err) {
    console.error("Failed to log activity:", err.message);
  }
}
