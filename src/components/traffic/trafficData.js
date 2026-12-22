export const TRAFFIC_TYPE_OPTIONS = ["OTP", "Transactional", "Promotional", "Other"].map((value) => ({
  value,
  label: value,
}));

export const TRAFFIC_RESULT_OPTIONS = ["In Progress", "Passed", "Failed"].map((value) => ({
  value,
  label: value,
}));

export const RESULT_VARIANT = { "In Progress": "warning", Passed: "success", Failed: "danger" };

/** Delivery-rate colour: A2P traffic is expected to deliver 95%+ to be considered healthy. */
export function rateVariant(rate) {
  if (rate === null || rate === undefined) return "neutral";
  if (rate >= 95) return "success";
  if (rate >= 85) return "warning";
  return "danger";
}

export const formatRate = (rate) => (rate === null || rate === undefined ? "-" : `${rate}%`);

export const calcRate = (sent, delivered) =>
  Number(sent) > 0 ? Math.round((Number(delivered) / Number(sent)) * 1000) / 10 : null;
