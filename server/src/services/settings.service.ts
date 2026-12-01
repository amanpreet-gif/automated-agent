import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { HttpError, unwrap } from "../utils/http";

export const settingsSchema = z.object({
  notifications: z.object({
    reminders: z.boolean().default(true),
    reminderLeadHours: z.number().int().min(1).max(168).default(24),
    emailDigest: z.boolean().default(false),
  }).default({}),
  voice: z.object({
    autoSpeak: z.boolean().default(false),
    language: z.string().max(16).default("en-US"),
    rate: z.number().min(0.5).max(2).default(1),
  }).default({}),
  automation: z.object({
    notifyOnFailure: z.boolean().default(true),
  }).default({}),
  followUp: z.object({
    enabled: z.boolean().default(true),
    defaultDelayDays: z.number().int().min(1).max(30).default(2),
  }).default({}),
});
export type Settings = z.infer<typeof settingsSchema>;

export const updateProfileSchema = z.object({
  full_name: z.string().trim().min(1).max(100).optional(),
  settings: settingsSchema.optional(),
});

interface ProfileRow { id: string; full_name: string | null; email: string | null; settings: unknown; created_at: string }

export async function getProfile(db: SupabaseClient, userId: string) {
  const row = unwrap<ProfileRow | null>(await db.from("profiles").select("*").eq("id", userId).maybeSingle());
  if (!row) throw new HttpError(404, "Profile not found. Did the database migration run?", "NO_PROFILE");
  return { ...row, settings: settingsSchema.parse(row.settings ?? {}) };
}

export async function updateProfile(db: SupabaseClient, userId: string, patch: z.infer<typeof updateProfileSchema>) {
  const row = unwrap<ProfileRow | null>(await db.from("profiles").update(patch).eq("id", userId).select().maybeSingle());
  if (!row) throw new HttpError(404, "Profile not found");
  return { ...row, settings: settingsSchema.parse(row.settings ?? {}) };
}
