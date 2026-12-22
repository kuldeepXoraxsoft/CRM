/**
 * Applies a completed FOLLOW_UP task to its account / lead: writes the history
 * entry (same shape the manual "Update follow-up" flow writes) and moves the
 * entity's followUpDate forward. Must run inside the caller's transaction so
 * the task and the account/lead can never disagree.
 *
 * Returns the entity type that was updated ("account" | "lead"), or null when
 * the task's account / lead no longer exists (deleted -> link was nulled).
 */
export async function applyFollowUpToEntity(tx, { task, remark }) {
  const newDate = task.nextFollowUpDate;

  if (task.accountId) {
    const account = await tx.account.findUnique({
      where: { id: task.accountId },
      select: { followUpDate: true },
    });
    if (!account) return null;

    await tx.followUpEntry.create({
      data: { accountId: task.accountId, previousDate: account.followUpDate, newDate, remark },
    });
    await tx.account.update({ where: { id: task.accountId }, data: { followUpDate: newDate } });
    return "account";
  }

  if (task.leadId) {
    const lead = await tx.lead.findUnique({
      where: { id: task.leadId },
      select: { followUpDate: true },
    });
    if (!lead) return null;

    await tx.followUpEntry.create({
      data: { leadId: task.leadId, previousDate: lead.followUpDate, newDate, remark },
    });
    await tx.lead.update({ where: { id: task.leadId }, data: { followUpDate: newDate } });
    return "lead";
  }

  return null;
}
