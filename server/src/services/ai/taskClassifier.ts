import { z } from "zod";

/** What the user is trying to do. */
export const intentSchema = z.enum([
  "chat", "create_task", "list_tasks", "reminders", "summarize_emails",
  "trigger_automation", "open_integration", "plan_project",
]);
export const applicationSchema = z.enum(["tasks", "automations", "gmail", "google_calendar", "none"]);

const lenientDate = z
  .string()
  .transform((s) => { const d = new Date(s); return Number.isNaN(d.getTime()) ? null : d.toISOString(); })
  .nullable()
  .optional();

/** The ONLY actions the AI may propose. Anything else is rejected by the backend. */
export const actionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("create_task"),
    params: z.object({
      title: z.string().trim().min(1).max(200),
      description: z.string().max(2000).nullable().optional(),
      priority: z.enum(["low", "medium", "high"]).default("medium"),
      due_date: lenientDate,
    }),
  }),
  z.object({
    type: z.literal("trigger_automation"),
    params: z.object({ automation_id: z.string().uuid(), input: z.record(z.unknown()).optional() }),
  }),
]);
export type ProposedAction = z.infer<typeof actionSchema>;

export const aiResponseSchema = z.object({
  intent: intentSchema.catch("chat"),
  application: applicationSchema.catch("none"),
  reply: z.string().min(1),
  plan: z.array(z.string()).catch([]),
  requires_workflow: z.boolean().catch(false),
  action: z.unknown().optional(),
});
export type AIResponse = Omit<z.infer<typeof aiResponseSchema>, "action"> & { action: ProposedAction | null };

/** Turn raw model text into a trusted structure. Never throws: falls back to a plain reply. */
export function parseAIResponse(raw: string): AIResponse {
  const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
  const fallback: AIResponse = { intent: "chat", application: "none", reply: raw.trim() || "I could not produce an answer.", plan: [], requires_workflow: false, action: null };
  let json: unknown;
  try { json = JSON.parse(cleaned); } catch { return fallback; }

  const base = aiResponseSchema.safeParse(json);
  if (!base.success) return fallback;

  const action = base.data.action ? actionSchema.safeParse(base.data.action) : null;
  return { ...base.data, action: action?.success ? action.data : null };
}
