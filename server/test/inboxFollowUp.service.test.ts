import assert from "node:assert/strict";
import { test } from "node:test";
import { buildInboxFollowUpNotifications } from "../src/services/inbox/inboxFollowUp.service";

const now = Date.parse("2026-03-10T12:00:00.000Z");

test("creates one generic inbox reminder after the configured delay", () => {
  const notifications = buildInboxFollowUpNotifications(
    [
      { id: "due-item", user_id: "user-1", created_at: "2026-03-08T12:00:00.000Z" },
      { id: "recent-item", user_id: "user-1", created_at: "2026-03-09T12:00:00.000Z" },
    ],
    [{ id: "user-1", settings: { followUp: { enabled: true, defaultDelayDays: 2 } } }],
    now,
  );

  assert.deepEqual(notifications, [{
    user_id: "user-1",
    title: "Inbox reply needs review",
    body: "An email reply is waiting for your review.",
    channel: "in_app",
    delivery_status: "delivered",
    metadata: { type: "inbox_follow_up", inbox_item_id: "due-item" },
    idempotency_key: "inbox-follow-up:due-item",
  }]);
});

test("does not create inbox reminders when follow-up reminders are disabled", () => {
  const notifications = buildInboxFollowUpNotifications(
    [{ id: "due-item", user_id: "user-1", created_at: "2026-03-01T12:00:00.000Z" }],
    [{ id: "user-1", settings: { followUp: { enabled: false, defaultDelayDays: 1 } } }],
    now,
  );

  assert.deepEqual(notifications, []);
});
