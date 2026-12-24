import client from "./client";

export const followUpsApi = {
  // Leads + live accounts whose follow-up is due today or overdue
  // -> { date, total, overdue, items: [{ type, id, customerName, status, followUpDate, overdue, cyvoraAM }] }
  due: () => client.get("/follow-ups/due").then((r) => r.data),
};