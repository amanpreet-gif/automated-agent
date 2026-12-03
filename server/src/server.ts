import { app } from "./app";
import { env } from "./config/env";
import { adminClient } from "./lib/supabase";
import { startInboxFollowUpReminderWorker } from "./services/inbox/inboxFollowUp.service";

app.listen(env.PORT, () => {
  console.log(`Server running on http://localhost:${env.PORT}`);
  if (adminClient) startInboxFollowUpReminderWorker(adminClient);
  else console.error("[inbox-follow-up] reminder worker not started because the service-role client is unavailable");
});
