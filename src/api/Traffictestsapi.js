import client from "./client";

export const trafficTestsApi = {
  // owner: { accountId } | { leadId } -> { data: [...tests], summary: {...} }
  list: (owner) => client.get("/traffic-tests", { params: owner }).then((r) => r.data),

  // data: { accountId | leadId, destination, trafficType, smsSent, smsDelivered, testDate, result, notes }
  create: (data) => client.post("/traffic-tests", data).then((r) => r.data),

  update: (id, data) => client.patch(`/traffic-tests/${id}`, data).then((r) => r.data),

  remove: (id) => client.delete(`/traffic-tests/${id}`),
};
