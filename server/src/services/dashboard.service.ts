import type { SupabaseClient } from "@supabase/supabase-js";
import { env } from "../config/env";
import { aiStatus } from "./ai";
import { listIntegrations } from "./integrations/integrations.service";
import { getReminders } from "./tasks.service";
import { unwrap } from "../utils/http";

async function count(db: SupabaseClient, table: string, filter?: [string, string]) {
  let q = db.from(table).select("*", { count: "exact", head: true });
  if (filter) q = q.eq(filter[0], filter[1]);
  const { count: n, error } = await q;
  if (error) return 0;
  return n ?? 0;
}

export async function getDashboard(db: SupabaseClient) {
  const [total, pending, inProgress, completed, activeAutomations, reminders, activity, integrations] = await Promise.all([
    count(db, "tasks"),
    count(db, "tasks", ["status", "pending"]),
    count(db, "tasks", ["status", "in_progress"]),
    count(db, "tasks", ["status", "completed"]),
    count(db, "automations", ["status", "active"]),
    getReminders(db, 7, 6),
    db.from("activity_logs").select("*").order("created_at", { ascending: false }).limit(8),
    listIntegrations(db),
  ]);
  const unreadQuery = db.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  const [notificationsResult, calls, remindersTable] = await Promise.all([
    unreadQuery,
    count(db, "call_history"),
    db.from("reminders").select("id,status,remind_at").in("status", ["pending", "snoozed", "missed"]).limit(200),
  ]);
  const reminderRows = (remindersTable.data ?? []) as { status: string }[];
  return {
    tasks: { total, pending, in_progress: inProgress, completed },
    activeAutomations,
    reminders,
    missedReminders: reminderRows.filter((r) => r.status === "missed").length,
    unreadNotifications: notificationsResult.count ?? 0,
    recentCalls: calls,
    recentActivity: unwrap<unknown[]>(activity),
    integrations: integrations.map((i: { provider: string; name: string; connection_status: string }) => ({ provider: i.provider, name: i.name, connection_status: i.connection_status })),
    ai: aiStatus(),
    agents: [
      { name: "Supervisor", responsibility: "Intent, delegation and coordination", provider: "groq", status: env.GROQ_API_KEY ? "available" : "needs_setup" },
      { name: "Email Intelligence", responsibility: "Email analysis and reply drafting", provider: "claude", status: env.ANTHROPIC_API_KEY ? "available" : "fallback_to_groq" },
      { name: "Communication Intelligence", responsibility: "WhatsApp and SMS preparation", provider: "gemini", status: env.GOOGLE_AI_API_KEY ? "available" : "fallback_to_groq" },
      { name: "Task and Reminder", responsibility: "Tasks, reminders and recurring schedules", provider: "groq", status: env.GROQ_API_KEY ? "available" : "needs_setup" },
      { name: "Voice and Calling", responsibility: "Voice interpretation and call scripts", provider: "groq", status: env.GROQ_API_KEY ? "available" : "needs_setup" },
      { name: "Research and Planning", responsibility: "Research and project planning", provider: "gemini", status: env.GOOGLE_AI_API_KEY ? "available" : "fallback_to_groq" },
      { name: "Automation", responsibility: "n8n selection and execution", provider: "n8n", status: env.N8N_BASE_URL ? "available" : "needs_setup" },
    ],
    n8nConfigured: Boolean(env.N8N_BASE_URL),
  };
}
