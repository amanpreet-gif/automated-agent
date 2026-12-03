import type { SupabaseClient } from "@supabase/supabase-js";
import type { Settings } from "../settings.service";
import { settingsSchema } from "../settings.service";
import { HttpError, unwrap } from "../../utils/http";

const MIN_FOLLOW_UP_DELAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_SCAN_LIMIT = 1000;
const WORKER_INTERVAL_MS = 60 * 1000;

interface PendingInboxItem {
  id: string;
  user_id: string;
  created_at: string;
}

interface ProfileSettings {
  id: string;
  settings: unknown;
}

interface InboxFollowUpNotification {
  user_id: string;
  title: string;
  body: string;
  channel: "in_app";
  delivery_status: "delivered";
  metadata: { type: "inbox_follow_up"; inbox_item_id: string };
  idempotency_key: string;
}

export function buildInboxFollowUpNotifications(
  items: PendingInboxItem[],
  profiles: ProfileSettings[],
  now: number,
): InboxFollowUpNotification[] {
  const settingsByUser = new Map<string, Settings>();
  for (const profile of profiles) {
    const parsed = settingsSchema.safeParse(profile.settings ?? {});
    if (parsed.success) settingsByUser.set(profile.id, parsed.data);
  }

  return items.flatMap((item) => {
    const settings = settingsByUser.get(item.user_id);
    if (!settings?.followUp.enabled) return [];
    const createdAt = Date.parse(item.created_at);
    if (!Number.isFinite(createdAt)) return [];
    const delayMs = settings.followUp.defaultDelayDays * MIN_FOLLOW_UP_DELAY_MS;
    if (createdAt > now - delayMs) return [];
    return [{
      user_id: item.user_id,
      title: "Inbox reply needs review",
      body: "An email reply is waiting for your review.",
      channel: "in_app" as const,
      delivery_status: "delivered" as const,
      metadata: { type: "inbox_follow_up" as const, inbox_item_id: item.id },
      idempotency_key: `inbox-follow-up:${item.id}`,
    }];
  });
}

export async function createInboxFollowUpNotifications(
  admin: SupabaseClient,
  now = Date.now(),
): Promise<number> {
  let offset = 0;
  let insertedCount = 0;
  while (true) {
    const pendingItems = unwrap<PendingInboxItem[]>(
      await admin.from("inbox_items")
        .select("id,user_id,created_at")
        .eq("status", "pending_approval")
        .lt("created_at", new Date(now - MIN_FOLLOW_UP_DELAY_MS).toISOString())
        .order("created_at", { ascending: true })
        .range(offset, offset + DEFAULT_SCAN_LIMIT - 1),
    );
    if (pendingItems.length === 0) return insertedCount;

    const userIds = [...new Set(pendingItems.map((item) => item.user_id))];
    const profiles = unwrap<ProfileSettings[]>(
      await admin.from("profiles").select("id,settings").in("id", userIds),
    );
    const enabledNotifications = buildInboxFollowUpNotifications(pendingItems, profiles, now);
    if (enabledNotifications.length > 0) {
      const currentItems = unwrap<PendingInboxItem[]>(
        await admin.from("inbox_items").select("id,user_id,created_at")
          .eq("status", "pending_approval")
          .in("id", enabledNotifications.map((notification) => notification.metadata.inbox_item_id)),
      );
      const pendingIds = new Set(currentItems.map((item) => item.id));
      const notifications = enabledNotifications.filter((notification) => pendingIds.has(notification.metadata.inbox_item_id));
      if (notifications.length > 0) {
        const { error } = await admin.from("notifications").upsert(notifications, {
          onConflict: "user_id,idempotency_key",
          ignoreDuplicates: true,
        });
        if (error) {
          console.error("[inbox-follow-up] notification insert failed", error.code, error.message, error.hint);
          throw new HttpError(500, "Could not create inbox follow-up notifications.", "INBOX_FOLLOW_UP_FAILED");
        }
        insertedCount += notifications.length;
      }
    }

    if (pendingItems.length < DEFAULT_SCAN_LIMIT) return insertedCount;
    offset += DEFAULT_SCAN_LIMIT;
  }
}

export function startInboxFollowUpReminderWorker(admin: SupabaseClient): () => void {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      await createInboxFollowUpNotifications(admin);
    } catch (error) {
      console.error(
        "[inbox-follow-up] reminder sweep failed",
        error instanceof HttpError ? error.code : "UNKNOWN",
        error instanceof Error ? error.message.slice(0, 200) : "non-error",
      );
    } finally {
      running = false;
    }
  };
  const timer = setInterval(() => { void run(); }, WORKER_INTERVAL_MS);
  timer.unref();
  void run();
  return () => clearInterval(timer);
}
