import client from "./client";

const clean = (params) =>
  Object.fromEntries(Object.entries(params).filter(([, value]) => value !== undefined && value !== ""));

export const tasksApi = {
  // filters: scope ("mine"), status, assigneeId, accountId, leadId,
  //          link ("general" | "account" | "lead"), due ("today" | "overdue"), sort ("due")
  list: ({ page = 1, limit = 10, search = "", ...filters } = {}) =>
    client.get("/tasks", { params: clean({ page, limit, search, ...filters }) }).then((r) => r.data),

  // Same filters as list() but no paging: every matching task with ALL its comments.
  // -> { data, count, truncated, limit }
  export: (filters = {}) =>
    client.get("/tasks/export", { params: clean(filters) }).then((r) => r.data),

  get: (id) => client.get(`/tasks/${id}`).then((r) => r.data),

  // data: { title, description, priority, dueDate, assigneeId?, accountId?, leadId? }
  create: (data) => client.post("/tasks", data).then((r) => r.data),

  // Any subset of: title, description, priority, dueDate, status, assigneeId, accountId, leadId
  update: (id, data) => client.patch(`/tasks/${id}`, data).then((r) => r.data),

  addComment: (id, text) => client.post(`/tasks/${id}/comments`, { text }).then((r) => r.data),

  remove: (id) => client.delete(`/tasks/${id}`),

  // Tasks linked to one account or one lead: { accountId } | { leadId }
  timeline: ({ accountId, leadId, page = 1 }) =>
    client.get("/tasks/timeline", { params: clean({ accountId, leadId, page }) }).then((r) => r.data),

  // Manager / admin dashboard: per-employee counts
  summary: () => client.get("/tasks/summary").then((r) => r.data),
};