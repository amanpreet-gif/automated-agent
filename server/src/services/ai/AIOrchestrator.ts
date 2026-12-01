import type { SupabaseClient, User } from "@supabase/supabase-js";
import { z } from "zod";
import type { Automation, Conversation, Message, Task } from "../../types/domain";
import { HttpError, unwrap } from "../../utils/http";
import { logActivity } from "../activity.service";
import { executeAutomation } from "../automation/automation.service";
import { connectedProviders } from "../integrations/integrations.service";
import { createTask } from "../tasks.service";
import { completeForAgent, type AgentName } from "./index";

function parsedIntentHint() { return null; }
function parsedAgentForMessage(message: string, _hint: null): AgentName {
  const text = message.toLowerCase();
  if (/email|mail|inbox|thread|reply/.test(text)) return "email";
  if (/whatsapp|sms|text message|rewrite|tone|communication/.test(text)) return "communication";
  if (/research|compare|plan|trip|project/.test(text)) return "research";
  if (/voice|call|remind|reminder|task|deadline/.test(text)) return "task";
  return "supervisor";
}
import { type ProposedAction, actionSchema, parseAIResponse } from "./taskClassifier";
import { buildSystemPrompt } from "./promptBuilder";

export const chatSchema = z.object({
  message: z.string().trim().min(1).max(4000),
  conversationId: z.string().uuid().optional(),
  timezone: z.string().max(64).optional(),
});

/**
 * 1. Save the user's message  2. Gather real context  3. Ask the LLM for a structured response
 * 4. Validate it  5. Store it. Any action is only a PROPOSAL until approveAction() is called.
 */
export async function handleChat(db: SupabaseClient, user: User, input: z.infer<typeof chatSchema>) {
  let conversationId = input.conversationId;
  if (conversationId) {
    const found = unwrap<{ id: string } | null>(await db.from("conversations").select("id").eq("id", conversationId).maybeSingle());
    if (!found) throw new HttpError(404, "Conversation not found");
  } else {
    const c = unwrap<Conversation>(await db.from("conversations").insert({ user_id: user.id, title: input.message.slice(0, 60) }).select().single());
    conversationId = c.id;
  }

  const userMessage = unwrap<Message>(
    await db.from("messages").insert({ conversation_id: conversationId, role: "user", content: input.message }).select().single(),
  );
  await logActivity(db, user.id, "user_command", input.message.slice(0, 300));

  const [history, tasks, automations, connected, profile] = await Promise.all([
    db.from("messages").select("role,content").eq("conversation_id", conversationId).in("role", ["user", "assistant"]).order("created_at", { ascending: false }).limit(12),
    db.from("tasks").select("id,title,priority,status,due_date").neq("status", "completed").order("created_at", { ascending: false }).limit(25),
    db.from("automations").select("id,name,description").eq("status", "active"),
    connectedProviders(db),
    db.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
  ]);

  const historyRows = unwrap<{ role: "user" | "assistant"; content: string }[]>(history).reverse();
  const openTasks = unwrap<Task[]>(tasks);
  const activeAutomations = unwrap<Automation[]>(automations);
  const userName = (profile.data as { full_name?: string } | null)?.full_name ?? "the user";

  const system = buildSystemPrompt({
    now: new Date().toISOString(),
    timezone: input.timezone ?? "UTC",
    userName,
    tasks: openTasks, automations: activeAutomations, connected,
  });

  let raw: string;
  try {
    const agent = parsedAgentForMessage(input.message, parsedIntentHint());
    const routed = await completeForAgent(agent, [{ role: "system", content: system }, ...historyRows], { json: true });
    raw = routed.text;
  } catch (err) {
    await logActivity(db, user.id, "error", `AI request failed: ${err instanceof Error ? err.message : "unknown"}`, "error");
    throw err;
  }

  const parsed = parseAIResponse(raw);
  let action: ProposedAction | null = parsed.action;
  let reply = parsed.reply;
  let actionLabel: string | null = null;

  // The model may only reference automations that really exist and are active for THIS user.
  if (action?.type === "trigger_automation") {
    const wanted = action.params.automation_id;
    const match = activeAutomations.find((a) => a.id === wanted);
    if (!match) {
      action = null;
      reply += "\n\n(I could not find that automation among your active ones, so I have not proposed running it.)";
    } else {
      actionLabel = `Run automation "${match.name}"`;
    }
  } else if (action?.type === "create_task") {
    const p = action.params;
    actionLabel = `Create task "${p.title}" (${p.priority} priority${p.due_date ? `, due ${p.due_date.slice(0, 10)}` : ""})`;
  }

  const assistantMessage = unwrap<Message>(
    await db.from("messages").insert({
      conversation_id: conversationId, role: "assistant", content: reply,
      metadata: {
        intent: parsed.intent, application: parsed.application, plan: parsed.plan,
        requires_workflow: parsed.requires_workflow, action, action_label: actionLabel, action_status: action ? "proposed" : null,
      },
    }).select().single(),
  );
  await db.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", conversationId);
  await logActivity(
    db, user.id, "ai_decision",
    `Intent: ${parsed.intent}${action ? `, proposed ${action.type}` : ", no action"}`,
  );

  return { conversationId, userMessage, assistantMessage };
}

async function loadProposal(db: SupabaseClient, messageId: string) {
  const msg = unwrap<Message | null>(await db.from("messages").select("*").eq("id", messageId).maybeSingle());
  if (!msg) throw new HttpError(404, "Message not found");
  return msg;
}

export async function approveAction(db: SupabaseClient, user: User, messageId: string) {
  const msg = await loadProposal(db, messageId);
  // Re-validate: stored JSON is not trusted just because it came from our own table.
  const action = actionSchema.safeParse(msg.metadata.action);
  if (!action.success) throw new HttpError(400, "This message has no valid proposed action", "NO_ACTION");

  // Atomic claim: only one request can flip "proposed" -> "executing" (prevents double execution).
  const claim = unwrap<Message[]>(
    await db.from("messages").update({ metadata: { ...msg.metadata, action_status: "executing" } })
      .eq("id", messageId).eq("metadata->>action_status", "proposed").select(),
  );
  if (claim.length === 0) throw new HttpError(409, "This action was already handled", "ALREADY_HANDLED");

  await logActivity(db, user.id, "action_approved", `Approved ${action.data.type}`);

  let summary: string;
  let result: unknown;
  try {
    if (action.data.type === "create_task") {
      const p = action.data.params;
      const task = await createTask(db, user.id, { title: p.title, description: p.description ?? null, priority: p.priority, status: "pending", due_date: p.due_date ?? null });
      summary = `Created task "${task.title}".`;
      result = { taskId: task.id };
      await logActivity(db, user.id, "task_created", `AI-approved task: ${task.title}`);
    } else {
      const log = await executeAutomation(db, user.id, action.data.params.automation_id, action.data.params.input ?? {});
      summary = log.execution_status === "running" ? "Automation started. Waiting for n8n to report back." : "Automation ran successfully.";
      result = { logId: log.id, status: log.execution_status };
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Action failed";
    await db.from("messages").update({ metadata: { ...msg.metadata, action_status: "failed", action_error: message } }).eq("id", messageId);
    await logActivity(db, user.id, "error", `Action ${action.data.type} failed: ${message}`, "error");
    throw err;
  }

  const updated = unwrap<Message>(
    await db.from("messages").update({ metadata: { ...msg.metadata, action_status: "executed", action_result: result } }).eq("id", messageId).select().single(),
  );
  const resultMessage = unwrap<Message>(
    await db.from("messages").insert({ conversation_id: msg.conversation_id, role: "assistant", content: summary, metadata: { kind: "action_result" } }).select().single(),
  );
  return { message: updated, resultMessage };
}

export async function rejectAction(db: SupabaseClient, user: User, messageId: string) {
  const msg = await loadProposal(db, messageId);
  const rows = unwrap<Message[]>(
    await db.from("messages").update({ metadata: { ...msg.metadata, action_status: "rejected" } })
      .eq("id", messageId).eq("metadata->>action_status", "proposed").select(),
  );
  if (rows.length === 0) throw new HttpError(409, "This action was already handled", "ALREADY_HANDLED");
  await logActivity(db, user.id, "action_rejected", "Dismissed a proposed action");
  return rows[0];
}

export async function listConversations(db: SupabaseClient) {
  return unwrap<Conversation[]>(await db.from("conversations").select("*").order("updated_at", { ascending: false }).limit(50));
}

export async function getConversation(db: SupabaseClient, id: string) {
  const conversation = unwrap<Conversation | null>(await db.from("conversations").select("*").eq("id", id).maybeSingle());
  if (!conversation) throw new HttpError(404, "Conversation not found");
  const messages = unwrap<Message[]>(await db.from("messages").select("*").eq("conversation_id", id).order("created_at", { ascending: true }).limit(200));
  return { conversation, messages };
}
