import prisma from "../config/db.js";


export async function buildLeadAccountScopeWhere(currentUser) {
  // SuperAdmin is the only global user.
  if (currentUser.role === "superAdmin") {
    return {};
  }

  // Every normal user must belong to a department.
  if (!currentUser.departmentId) {
    return {
      departmentId: "__NO_DEPARTMENT__",
    };
  }

  // Department Admin
  if (currentUser.role === "admin") {
    return {
      departmentId: currentUser.departmentId,
    };
  }

  // Manager
  if (currentUser.role === "manager") {
    const employees = await prisma.user.findMany({
      where: {
        managerId: currentUser.id,
        departmentId: currentUser.departmentId,
      },
      select: {
        id: true,
      },
    });

    const ids = [
      currentUser.id,
      ...employees.map((employee) => employee.id),
    ];

    return {
      departmentId: currentUser.departmentId,
      cyvoraAMId: {
        in: ids,
      },
    };
  }

  // Employee
  return {
    departmentId: currentUser.departmentId,
    cyvoraAMId: currentUser.id,
  };
}

export async function buildTeamScopeWhere(currentUser) {
  if (currentUser.role === "superAdmin") {
    return {};
  }

  if (!currentUser.departmentId) {
    return {
      departmentId: "__NO_DEPARTMENT__",
    };
  }

  if (currentUser.role === "admin") {
    return {
      departmentId: currentUser.departmentId,
    };
  }

  if (currentUser.role === "manager") {
    return {
      departmentId: currentUser.departmentId,
      managerId: currentUser.id,
    };
  }

  return {
    departmentId: currentUser.departmentId,
    id: currentUser.teamId || "__NO_TEAM__",
  };
}
export async function buildTaskScopeWhere(currentUser) {
  if (currentUser.role === "superAdmin") {
    return {};
  }

  if (!currentUser.departmentId) {
    return {
      assignee: {
        departmentId: "__NO_DEPARTMENT__",
      },
    };
  }

  if (currentUser.role === "admin") {
    return {
      assignee: {
        departmentId: currentUser.departmentId,
      },
    };
  }

  if (currentUser.role === "manager") {
    const employees = await prisma.user.findMany({
      where: {
        managerId: currentUser.id,
        departmentId: currentUser.departmentId,
      },
      select: {
        id: true,
      },
    });

    const assigneeIds = [
      currentUser.id,
      ...employees.map((employee) => employee.id),
    ];

    return {
      assigneeId: {
        in: assigneeIds,
      },
      assignee: {
        departmentId: currentUser.departmentId,
      },
    };
  }

  // Employee → only own tasks inside their department
  return {
    assigneeId: currentUser.id,
    assignee: {
      departmentId: currentUser.departmentId,
    },
  };
}

/**
 * Meetings a user may see: hosted by / inviting them (employee), plus their
 * direct reports' meetings (manager), whole department (admin), everything
 * (superAdmin). Shared by the meetings list and the dashboard calendar.
 */
export async function buildMeetingScopeWhere(currentUser) {
  if (currentUser.role === "superAdmin") return {};

  if (!currentUser.departmentId) {
    return { departmentId: "__NO_DEPARTMENT__" };
  }

  if (currentUser.role === "admin") {
    return { departmentId: currentUser.departmentId };
  }

  if (currentUser.role === "manager") {
    const employees = await prisma.user.findMany({
      where: { managerId: currentUser.id },
      select: { id: true },
    });
    const ids = employees.map((employee) => employee.id);

    return {
      departmentId: currentUser.departmentId,
      OR: [
        { hostId: currentUser.id },
        { participants: { some: { userId: currentUser.id } } },
        { hostId: { in: ids } },
        { participants: { some: { userId: { in: ids } } } },
      ],
    };
  }

  return {
    departmentId: currentUser.departmentId,
    OR: [
      { hostId: currentUser.id },
      { participants: { some: { userId: currentUser.id } } },
    ],
  };
}

/**
 * Users whose tasks the current user may see - drives the task summary on the
 * dashboard. Mirrors buildTaskScopeWhere (same people, expressed as a User filter).
 */
export async function buildTaskUserScopeWhere(currentUser) {
  const activeStaff = { status: "Active", role: { not: "superAdmin" } };

  if (currentUser.role === "superAdmin") return activeStaff;

  if (!currentUser.departmentId) return { id: "__NO_USER__" };

  if (currentUser.role === "admin") {
    return { ...activeStaff, departmentId: currentUser.departmentId };
  }

  if (currentUser.role === "manager") {
    return {
      ...activeStaff,
      departmentId: currentUser.departmentId,
      OR: [{ id: currentUser.id }, { managerId: currentUser.id }],
    };
  }

  return { ...activeStaff, id: currentUser.id };
}
