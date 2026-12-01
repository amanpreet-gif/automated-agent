import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Task } from "../types/domain";
import { HttpError, unwrap } from "../utils/http";

export const prioritySchema = z.enum(["low", "medium", "high"]);
export const statusSchema = z.enum(["pending", "in_progress", "completed"]);

export const createTaskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(2000).nullable().optional(),
  priority: prioritySchema.default("medium"),
  status: statusSchema.default("pending"),
  due_date: z.string().datetime({ offset: true }).nullable().optional(),
});
export const updateTaskSchema = createTaskSchema.partial();
export type CreateTaskInput = z.infer<typeof createTaskSchema>;

export const listTasksQuerySchema = z.object({
  status: statusSchema.optional(),
  priority: prioritySchema.optional(),
});

export async function createTask(db: SupabaseClient, userId: string, input: CreateTaskInput): Promise<Task> {
  return unwrap<Task>(await db.from("tasks").insert({ ...input, user_id: userId }).select().single());
}

export async function listTasks(db: SupabaseClient, q: z.infer<typeof listTasksQuerySchema>): Promise<Task[]> {
  let query = db.from("tasks").select("*").order("created_at", { ascending: false }).limit(500);
  if (q.status) query = query.eq("status", q.status);
  if (q.priority) query = query.eq("priority", q.priority);
  return unwrap<Task[]>(await query);
}

export async function updateTask(db: SupabaseClient, id: string, patch: z.infer<typeof updateTaskSchema>): Promise<Task> {
  const row = unwrap<Task | null>(await db.from("tasks").update(patch).eq("id", id).select().maybeSingle());
  if (!row) throw new HttpError(404, "Task not found");
  return row;
}

export async function deleteTask(db: SupabaseClient, id: string): Promise<void> {
  const row = unwrap<Task | null>(await db.from("tasks").delete().eq("id", id).select().maybeSingle());
  if (!row) throw new HttpError(404, "Task not found");
}

/** Tasks that are overdue or due within the next `days` days and not completed. */
export async function getReminders(db: SupabaseClient, days = 7, limit = 8): Promise<Task[]> {
  const until = new Date(Date.now() + days * 86_400_000).toISOString();
  return unwrap<Task[]>(
    await db.from("tasks").select("*").neq("status", "completed").not("due_date", "is", null)
      .lte("due_date", until).order("due_date", { ascending: true }).limit(limit),
  );
}
