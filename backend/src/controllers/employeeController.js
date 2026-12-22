import bcrypt from "bcryptjs";

import prisma from "../config/db.js";
import ApiError from "../utils/ApiError.js";
import asyncHandler from "../utils/asyncHandler.js";
import { logActivity } from "../utils/activityLogger.js";
import { ROLES } from "../constants/allowedValues.js";
import { getPagination } from "../utils/pagination.js";
import { sendWelcomeEmail } from "../services/Emailservice/Mailservice.js";

const SAFE_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  status: true,
  departmentId: true,
  managerId: true,
  teamId: true,
  joinedDate: true,

  manager: {
    select: {
      id: true,
      name: true,
    },
  },

  team: {
    select: {
      id: true,
      name: true,
    },
  },
};

export const listEmployees = asyncHandler(async (req, res) => {
  const { role, id, departmentId } = req.user;

  let where = {};


  if (role === "admin") { where = { departmentId, }; } 
  else if (role === "manager") {
    where = { OR: [ { managerId: id, }, { id, }, ], }; } 
    else if (role === "employee") { where = { id, }; }

  const { page, limit, skip } = getPagination(req);
  const search = req.query.search?.trim();

  if (search) {
    where.AND = [
      {
        OR: [
          {
            name: {
              contains: search,
              mode: "insensitive",
            },
          },
          {
            email: {
              contains: search,
              mode: "insensitive",
            },
          },
          {
            team: {
              name: {
                contains: search,
                mode: "insensitive",
              },
            },
          },
        ],
      },
    ];
  }

  const [employees, total] = await prisma.$transaction([
    prisma.user.findMany({
      where,
      select: SAFE_SELECT,
      orderBy: [
        {
          createdAt: "desc",
        },
        {
          id: "desc",
        },
      ],

      skip,
      take: limit,
    }),

    prisma.user.count({
      where,
    }),
  ]);

  const totalPages = Math.ceil(total / limit);
  res.json({
    data: employees,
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

export const createEmployee = asyncHandler(async (req, res) => {
  const {
    name,
    email,
    password,
    role,
    managerId,
    teamId,
    status,
  } = req.body;

  if (!name?.trim() || !email?.trim() || !password) {
    throw new ApiError(
      400,
      "Name, email and password are required."
    );
  }

  if (role && !ROLES.includes(role)) {
    throw new ApiError(400, "Invalid role.");
  }

  let finalRole = role || "employee";
  let finalManagerId = managerId || null;

  // Manager can only create employees under himself.
  if (req.user.role === "manager") {
    finalRole = "employee";
    finalManagerId = req.user.id;
  }

  // Hash the password for database storage.
  const hashed = await bcrypt.hash(password, 10);

  const employee = await prisma.user.create({
    data: {
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password: hashed,
      role: finalRole,
      departmentId: req.user.departmentId,
      managerId: finalManagerId,
      teamId: teamId || null,
      status: status || "Active",
    },
    select: SAFE_SELECT,
  });

  await logActivity(
    req.user.id,
    `${req.user.name} added ${employee.name} as a new employee`,
    "employee",
    employee.departmentId,
  );

  // Send welcome email without delaying the API response.
  // "password" is the original password from the request.
  if (employee.status === "Active") {
    sendWelcomeEmail({
      to: employee.email,
      name: employee.name,
      temporaryPassword: password,
      departmentId: employee.departmentId,
    }).catch((err) => {
      console.error("Welcome email failed:", err.message);
    });
  }

  res.status(201).json(employee);
});

export const updateEmployee = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const {
    name,
    email,
    role,
    managerId,
    teamId,
    status,
  } = req.body;

  const existing = await prisma.user.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new ApiError(404, "Employee not found.");
  }

  const data = {
    name: name ?? existing.name,
    email: email ?? existing.email,
    managerId: managerId ?? existing.managerId,
    teamId: teamId ?? existing.teamId,
    status: status ?? existing.status,
  };

  // Only admin can change someone's role.
  if (req.user.role === "admin" && role) {
    if (!ROLES.includes(role)) {
      throw new ApiError(400, "Invalid role.");
    }

    data.role = role;
  }

  const updated = await prisma.user.update({
    where: { id },

    data,

    select: SAFE_SELECT,
  });

  // Feed: only changes that matter (role, status, reporting manager) - not a
  // typo fix in a name or email.
  const changes = [];
  if (existing.role !== updated.role) changes.push(`role to ${updated.role}`);
  if (existing.status !== updated.status) changes.push(`status to ${updated.status}`);
  if (existing.managerId !== updated.managerId) changes.push("reporting manager");

  if (changes.length > 0) {
    await logActivity(
      req.user.id,
      `${req.user.name} changed ${updated.name}'s ${changes.join(", ")}`,
      "employee",
      existing.departmentId,
    );
  }

  res.json(updated);
});

export const deleteEmployee = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const existing = await prisma.user.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new ApiError(404, "Employee not found.");
  }

  await prisma.user.delete({
    where: { id },
  });

  await logActivity(
    req.user.id,
    `${req.user.name} removed ${existing.name}`,
    "employee",
    existing.departmentId,
  );

  res.status(204).send();
});