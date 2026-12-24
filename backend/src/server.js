import "dotenv/config";
import cron from "node-cron";

import app from "./app.js";
import { runFollowUpReminderJob } from "./jobs/followUpReminder.js";
import { runMeetingReminderJob } from "./jobs/meetingReminder.js";
import { runManagerTaskDigestJob } from "./jobs/managerTaskDigest.js";

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Cyvora CRM backend running on http://localhost:${PORT}`);
});

cron.schedule(
  "*/10 * * * *",
  () => {
    console.log("Running follow-up reminder job...");

    runFollowUpReminderJob().catch((err) =>
      console.error("Follow-up reminder job failed:", err)
    );
  },
  {
    timezone: "Asia/Kolkata",
  }
);

runFollowUpReminderJob().catch((err) =>
  console.error("Follow-up reminder job (startup run) failed:", err)
);
cron.schedule("*/5 * * * *", () => runMeetingReminderJob().catch((err) => console.error("Meeting reminder job failed:", err)), { timezone: "Asia/Kolkata" });
runMeetingReminderJob().catch((err) => console.error("Meeting reminder startup failed:", err));

// Daily team task summary email to every manager (default: 6:30 PM IST, Mon-Sat).
// TASK_DIGEST_CRON changes the schedule; TASK_DIGEST_ENABLED=false turns it off.
const digestSchedule = process.env.TASK_DIGEST_CRON || "30 18 * * 1-6";

if (process.env.TASK_DIGEST_ENABLED !== "false") {
  if (cron.validate(digestSchedule)) {
    cron.schedule(
      digestSchedule,
      () => runManagerTaskDigestJob().catch((err) => console.error("Manager task digest job failed:", err)),
      { timezone: "Asia/Kolkata" }
    );
    console.log(`Manager task digest scheduled: "${digestSchedule}" (Asia/Kolkata).`);
  } else {
    console.error(`TASK_DIGEST_CRON "${digestSchedule}" is not a valid cron expression - digest not scheduled.`);
  }
} else {
  console.log("Manager task digest is OFF (TASK_DIGEST_ENABLED=false) - no scheduled emails will be sent.");
}