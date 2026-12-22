import client from "./client";

export const activityApi = {
  list: ({ limit } = {}) => client.get("/activity", { params: { limit } }).then((r) => r.data),
};
