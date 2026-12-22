import prisma from "../config/db.js";
import ApiError from "../utils/ApiError.js";
import asyncHandler from "../utils/asyncHandler.js";
import { logActivity } from "../utils/activityLogger.js";
import { buildLeadAccountScopeWhere } from "../utils/scope.js";
import { TRAFFIC_TEST_RESULTS, TRAFFIC_TEST_TYPES } from "../constants/allowedValues.js";

const CREATOR_SELECT = { id: true, name: true };
const LEADERSHIP_ROLES = ["manager", "admin", "superAdmin"];

/** Adds the delivery rate (%), computed - never stored, so it can't drift. */
function withRate(test) {
  return {
    ...test,
    deliveryRate:
      test.smsSent > 0 ? Math.round((test.smsDelivered / test.smsSent) * 1000) / 10 : null,
  };
}

/**
 * The test's account / lead must be one the user can open themselves.
 * Returns the owner filter ({ accountId } | { leadId }) once verified.
 */
async function resolveOwner({ accountId, leadId }, currentUser) {
  if (!!accountId === !!leadId) {
    throw new ApiError(400, "Provide either accountId or leadId.");
  }

  const scope = await buildLeadAccountScopeWhere(currentUser);

  if (accountId) {
    const account = await prisma.account.findFirst({ where: { id: accountId, ...scope }, select: { id: true, customerName: true } });
    if (!account) throw new ApiError(404, "Account not found.");
    return { owner: { accountId }, ownerName: account.customerName };
  }

  const lead = await prisma.lead.findFirst({ where: { id: leadId, ...scope }, select: { id: true, customerName: true } });
  if (!lead) throw new ApiError(404, "Lead not found.");
  return { owner: { leadId }, ownerName: lead.customerName };
}

function parseCount(value, label) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0) {
    throw new ApiError(400, `${label} must be a whole number, 0 or more.`);
  }
  return number;
}

function parseTestDate(value) {
  if (value === undefined || value === null || value === "") return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new ApiError(400, "Test date is invalid.");
  return date;
}

function validateFields({ destination, trafficType, result, smsSent, smsDelivered }) {
  if (destination !== undefined && !destination?.trim()) {
    throw new ApiError(400, "Destination is required.");
  }
  if (trafficType !== undefined && !TRAFFIC_TEST_TYPES.includes(trafficType)) {
    throw new ApiError(400, `Traffic type must be one of: ${TRAFFIC_TEST_TYPES.join(", ")}.`);
  }
  if (result !== undefined && !TRAFFIC_TEST_RESULTS.includes(result)) {
    throw new ApiError(400, `Result must be one of: ${TRAFFIC_TEST_RESULTS.join(", ")}.`);
  }
  if (smsSent !== undefined && smsDelivered !== undefined && smsDelivered > smsSent) {
    throw new ApiError(400, "Delivered SMS cannot be more than sent SMS.");
  }
}

async function getEditableTest(id, currentUser) {
  const test = await prisma.trafficTest.findUnique({ where: { id } });
  if (!test) throw new ApiError(404, "Test not found.");

  // must still be able to see the account / lead it belongs to
  const { ownerName } = await resolveOwner(
    { accountId: test.accountId || undefined, leadId: test.leadId || undefined },
    currentUser,
  );

  if (!LEADERSHIP_ROLES.includes(currentUser.role) && test.createdById !== currentUser.id) {
    throw new ApiError(403, "You can only change tests you added.");
  }

  return { test, ownerName };
}

export const listTrafficTests = asyncHandler(async (req, res) => {
  const { owner } = await resolveOwner(req.query, req.user);

  const tests = await prisma.trafficTest.findMany({
    where: owner,
    include: { createdBy: { select: CREATOR_SELECT } },
    orderBy: [{ testDate: "desc" }, { id: "desc" }],
  });

  const rated = tests.map(withRate);

  // Overall picture across every test (a test with 0 sent adds nothing)
  const sent = tests.reduce((sum, test) => sum + test.smsSent, 0);
  const delivered = tests.reduce((sum, test) => sum + test.smsDelivered, 0);

  res.json({
    data: rated,
    summary: {
      total: tests.length,
      passed: tests.filter((test) => test.result === "Passed").length,
      failed: tests.filter((test) => test.result === "Failed").length,
      inProgress: tests.filter((test) => test.result === "In Progress").length,
      smsSent: sent,
      smsDelivered: delivered,
      deliveryRate: sent > 0 ? Math.round((delivered / sent) * 1000) / 10 : null,
    },
  });
});

export const createTrafficTest = asyncHandler(async (req, res) => {
  const { accountId, leadId, destination, trafficType, result, notes } = req.body;

  const { owner } = await resolveOwner({ accountId, leadId }, req.user);

  const smsSent = parseCount(req.body.smsSent ?? 0, "SMS sent");
  const smsDelivered = parseCount(req.body.smsDelivered ?? 0, "SMS delivered");

  validateFields({ destination: destination ?? "", trafficType, result, smsSent, smsDelivered });

  const test = await prisma.trafficTest.create({
    data: {
      ...owner,
      destination: destination.trim(),
      trafficType: trafficType || "OTP",
      result: result || "In Progress",
      smsSent,
      smsDelivered,
      testDate: parseTestDate(req.body.testDate),
      notes: notes?.trim() || null,
      createdById: req.user.id,
    },
    include: { createdBy: { select: CREATOR_SELECT } },
  });

  res.status(201).json(withRate(test));
});

export const updateTrafficTest = asyncHandler(async (req, res) => {
  const { test, ownerName } = await getEditableTest(req.params.id, req.user);
  const body = req.body;

  const data = {};
  if (body.destination !== undefined) data.destination = body.destination?.trim();
  if (body.trafficType !== undefined) data.trafficType = body.trafficType;
  if (body.result !== undefined) data.result = body.result;
  if (body.notes !== undefined) data.notes = body.notes?.trim() || null;
  if (body.testDate !== undefined) data.testDate = parseTestDate(body.testDate);
  if (body.smsSent !== undefined) data.smsSent = parseCount(body.smsSent, "SMS sent");
  if (body.smsDelivered !== undefined) data.smsDelivered = parseCount(body.smsDelivered, "SMS delivered");

  validateFields({
    ...data,
    // check the delivered <= sent rule against the values the row will end up with
    smsSent: data.smsSent ?? test.smsSent,
    smsDelivered: data.smsDelivered ?? test.smsDelivered,
  });

  if (Object.keys(data).length === 0) throw new ApiError(400, "Nothing to update.");

  const updated = await prisma.trafficTest.update({
    where: { id: test.id },
    data,
    include: { createdBy: { select: CREATOR_SELECT } },
  });

  // Only the verdict is feed-worthy, not every count correction.
  if (data.result && data.result !== test.result && data.result !== "In Progress") {
    await logActivity(
      req.user.id,
      `${req.user.name} marked the ${updated.destination} traffic test for "${ownerName}" as ${data.result}`,
      test.accountId ? "account" : "lead",
      req.user.departmentId,
    );
  }

  res.json(withRate(updated));
});

export const deleteTrafficTest = asyncHandler(async (req, res) => {
  const { test } = await getEditableTest(req.params.id, req.user);

  await prisma.trafficTest.delete({ where: { id: test.id } });

  res.status(204).send();
});
