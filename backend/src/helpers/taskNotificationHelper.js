import prisma from "../config/db.js";
import { notifyMany } from "../services/notificationService.js";

/**
 * Notifies the people involved in a task: the assignee, whoever created /
 * assigned it, and the assignee's direct manager. The actor is never notified
 * about their own action. (Department-wide broadcasts were dropped - with
 * employees now creating their own tasks they would be pure noise.)
 */
export async function notifyTaskStakeholders({
  task,
  actor,
  type,
  title,
  message,
  extraUserIds = [],
}) {
  const recipientIds = new Set(extraUserIds);

  if (task.assigneeId) recipientIds.add(task.assigneeId);
  if (task.assignedById) recipientIds.add(task.assignedById);

  if (task.assigneeId) {
    const assignee = await prisma.user.findUnique({
      where: { id: task.assigneeId },
      select: { managerId: true },
    });

    if (assignee?.managerId) recipientIds.add(assignee.managerId);
  }

  if (actor?.id) recipientIds.delete(actor.id);

  await notifyMany({
    userIds: [...recipientIds],
    type,
    title,
    message,
    entityType: "task",
    entityId: task.id,
  });
}
