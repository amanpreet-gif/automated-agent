import type { SupabaseClient } from "@supabase/supabase-js";

export type ActivityStatus = "success" | "error" | "pending";

/** Best-effort audit log: a logging failure must never break the user's request. */
export async function logActivity(
  db: SupabaseClient,
  userId: string,
  action: string,
  description: string,
  status: ActivityStatus = "success",
) {
  const { error } = await db.from("activity_logs").insert({ user_id: userId, action, description, status });
  if (error) console.error("[activity]", error.message);
}
