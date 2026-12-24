import prisma from "../config/db.js";
import asyncHandler from "../utils/asyncHandler.js";
import { buildLeadAccountScopeWhere } from "../utils/scope.js";
import { getTodayBounds } from "../utils/dateRange.js";

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const PER_TYPE_LIMIT = 15;
const FEED_LIMIT = 20;

// Not worth chasing: spam, dead or parked leads.
const IGNORED_LEAD_STATUSES = ["Spam", "Inactive", "On Hold"];

const OWNER_SELECT = { id: true, name: true };

/**
 * Leads and live accounts whose follow-up date is today or already past -
 * the "who do I need to call today" list. Scoped like leads / accounts
 * everywhere else (employee: own, manager: team, admin: department).
 */
export const getDueFollowUps = asyncHandler(async (req, res) => {
  const scope = await buildLeadAccountScopeWhere(req.user);

  // Follow-up dates carry a time of day, so compare against real IST day edges.
  const { date, start, end } = getTodayBounds();
  const todayStart = new Date(start.getTime() - IST_OFFSET_MS);
  const todayEnd = new Date(end.getTime() - IST_OFFSET_MS);

  const dueWhere = { not: null, lt: todayEnd };
  const overdueWhere = { not: null, lt: todayStart };

  const leadWhere = { ...scope, status: { notIn: IGNORED_LEAD_STATUSES }, followUpDate: dueWhere };
  const accountWhere = { ...scope, status: "Live", followUpDate: dueWhere };

  const select = {
    id: true,
    customerName: true,
    status: true,
    followUpDate: true,
    cyvoraAM: { select: OWNER_SELECT },
  };
  const orderBy = [{ followUpDate: "asc" }, { id: "asc" }];

  const [leads, accounts, leadTotal, accountTotal, leadOverdue, accountOverdue] = await Promise.all([
    prisma.lead.findMany({ where: leadWhere, select, orderBy, take: PER_TYPE_LIMIT }),
    prisma.account.findMany({ where: accountWhere, select, orderBy, take: PER_TYPE_LIMIT }),
    prisma.lead.count({ where: leadWhere }),
    prisma.account.count({ where: accountWhere }),
    prisma.lead.count({ where: { ...leadWhere, followUpDate: overdueWhere } }),
    prisma.account.count({ where: { ...accountWhere, followUpDate: overdueWhere } }),
  ]);

  const items = [
    ...leads.map((lead) => ({ ...lead, type: "lead" })),
    ...accounts.map((account) => ({ ...account, type: "account" })),
  ]
    .sort((a, b) => a.followUpDate - b.followUpDate)
    .slice(0, FEED_LIMIT)
    .map((item) => ({ ...item, overdue: item.followUpDate < todayStart }));

  res.json({
    date,
    total: leadTotal + accountTotal,
    overdue: leadOverdue + accountOverdue,
    items,
  });
});