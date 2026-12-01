import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { HttpError, unwrap } from "../utils/http";

export const reminderSchema = z.object({
  task_id: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(1).max(200),
  message: z.string().max(2000).nullable().optional(),
  remind_at: z.string().datetime({ offset: true }),
  timezone: z.string().trim().min(1).max(64).default("UTC"),
  recurrence: z.string().max(200).nullable().optional(),
  priority: z.enum(["low", "medium", "high"]).default("medium"),
  status: z.enum(["pending", "snoozed", "completed", "missed", "cancelled"]).default("pending"),
  snoozed_until: z.string().datetime({ offset: true }).nullable().optional(),
  metadata: z.record(z.unknown()).optional(),
});

export async function listReminders(db: SupabaseClient) {
  return unwrap<unknown[]>(await db.from("reminders").select("*").order("remind_at", { ascending: true }).limit(500));
}
export async function createReminder(db: SupabaseClient, userId: string, input: z.infer<typeof reminderSchema>) {
  const reminder = unwrap<unknown>(await db.from("reminders").insert({ ...input, user_id: userId }).select().single());
  await db.from("activity_logs").insert({ user_id: userId, action: "reminder_created", description: input.title });
  return reminder;
}
export async function updateReminder(db: SupabaseClient, id: string, patch: Partial<z.infer<typeof reminderSchema>>) {
  const row = unwrap<unknown | null>(await db.from("reminders").update(patch).eq("id", id).select().maybeSingle());
  if (!row) throw new HttpError(404, "Reminder not found");
  return row;
}
export async function deleteReminder(db: SupabaseClient, id: string) {
  const row = unwrap<unknown | null>(await db.from("reminders").delete().eq("id", id).select().maybeSingle());
  if (!row) throw new HttpError(404, "Reminder not found");
}

export async function listNotifications(db: SupabaseClient) {
  return unwrap<unknown[]>(await db.from("notifications").select("*").order("created_at", { ascending: false }).limit(200));
}
export async function readNotification(db: SupabaseClient, id: string) {
  const row = unwrap<unknown | null>(await db.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id).select().maybeSingle());
  if (!row) throw new HttpError(404, "Notification not found");
  return row;
}
export async function listCalls(db: SupabaseClient) {
  return unwrap<unknown[]>(await db.from("call_history").select("*").order("created_at", { ascending: false }).limit(200));
}
